import { NextRequest, NextResponse } from "next/server";
import { resolveActiveAccount } from "@/lib/auth";
import {
  clearTokenCookie,
  refreshSlidingSessionIfNeeded,
  TOKEN_COOKIE_NAME,
  verifyJwt,
} from "@/lib/jwt";
import { logOperation } from "@/lib/operation-log";

function getCorsHeaders(request: NextRequest): Headers {
  const origin = request.headers.get("origin");
  const headers = new Headers();
  if (origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
  } else {
    headers.set("Access-Control-Allow-Origin", "*");
  }
  headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, PATCH, OPTIONS");
  headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Requested-With, Accept"
  );
  headers.set("Access-Control-Max-Age", "86400");
  return headers;
}

function withCorsHeaders(response: NextResponse, headers: Headers): NextResponse {
  headers.forEach((value, key) => response.headers.set(key, value));
  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApiRequest = pathname.startsWith("/api/");

  if (isApiRequest) {
    const corsHeaders = getCorsHeaders(request);

    if (request.method === "OPTIONS") {
      return withCorsHeaders(new NextResponse(null, { status: 204 }), corsHeaders);
    }

    // ログイン・ログアウトAPIは未認証でも利用可能にする。
    const isPublicAuthRequest =
      pathname === "/api/v1/auth/login" || pathname === "/api/v1/auth/logout";
    if (isPublicAuthRequest) {
      const response = NextResponse.next();
      return withCorsHeaders(response, corsHeaders);
    }

    const cookieToken = request.cookies.get(TOKEN_COOKIE_NAME)?.value;
    const authorization = request.headers.get("authorization");
    const bearerToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    const token = cookieToken || bearerToken;
    const user = token ? await verifyJwt(token) : null;

    if (!user) {
      logOperation(request, {
        action: "AUTH_UNAUTHORIZED",
        result: "DENIED",
        status: 401,
        metadata: { reason: token ? "INVALID_OR_EXPIRED_TOKEN" : "MISSING_TOKEN" },
      });
      const response = NextResponse.json(
        {
          success: false,
          error: "UNAUTHORIZED",
          message: "認証が必要です。ログインしてください。",
        },
        { status: 401 }
      );
      if (
        cookieToken ||
        pathname === "/api/v1/auth/me" ||
        pathname === "/api/v1/auth/password" ||
        pathname === "/api/v1/employees/me/profile"
      ) {
        clearTokenCookie(response);
      }
      return withCorsHeaders(response, corsHeaders);
    }

    let account;
    try {
      account = await resolveActiveAccount(user);
    } catch (error) {
      console.error("Proxy account verification error:", error);
      const response = NextResponse.json(
        {
          success: false,
          error: "INTERNAL_SERVER_ERROR",
          message: "サーバー内部エラーが発生しました。",
        },
        { status: 500 }
      );
      return withCorsHeaders(response, corsHeaders);
    }

    if (account.status === "not_found") {
      logOperation(request, {
        action: "AUTH_UNAUTHORIZED",
        result: "DENIED",
        status: 401,
        actor: { id: user.id, loginId: user.login_id, role: user.role },
        metadata: { reason: "ACCOUNT_NOT_FOUND" },
      });
      const response = NextResponse.json(
        {
          success: false,
          error: "UNAUTHORIZED",
          message: "認証が必要です。ログインしてください。",
        },
        { status: 401 }
      );
      clearTokenCookie(response);
      return withCorsHeaders(response, corsHeaders);
    }

    if (account.status === "locked") {
      logOperation(request, {
        action: "AUTH_LOCKED_ACCESS",
        result: "DENIED",
        status: 403,
        actor: { id: user.id, loginId: user.login_id, role: user.role },
        metadata: { reason: "ACCOUNT_LOCKED" },
      });
      const response = NextResponse.json(
        {
          success: false,
          error: "ACCOUNT_LOCKED",
          message: "アカウントがロックされています。管理者に問い合わせてください。",
        },
        { status: 403 }
      );
      clearTokenCookie(response);
      return withCorsHeaders(response, corsHeaders);
    }

    const activeUser = account.user;

    // 管理者専用APIへの一般社員アクセスは proxy.ts で一元的に 403 を返却する（AI_SPECIFICATION.md 6.1）
    const isAdminApiRequest = pathname === "/api/v1/admin" || pathname.startsWith("/api/v1/admin/");
    if (isAdminApiRequest && activeUser.role !== "ADMIN") {
      logOperation(request, {
        action: "AUTH_FORBIDDEN",
        result: "DENIED",
        status: 403,
        actor: { id: activeUser.id, loginId: activeUser.login_id, role: activeUser.role },
        metadata: { reason: "ADMIN_REQUIRED" },
      });
      const response = NextResponse.json(
        {
          success: false,
          error: "FORBIDDEN",
          message: "管理者権限が必要です。",
        },
        { status: 403 }
      );
      if (cookieToken) {
        await refreshSlidingSessionIfNeeded(response, activeUser);
      }
      return withCorsHeaders(response, corsHeaders);
    }

    const response = NextResponse.next();
    if (cookieToken) {
      await refreshSlidingSessionIfNeeded(response, activeUser);
    }
    return withCorsHeaders(response, corsHeaders);
  }

  // モック時は Cookie を使わないため、クライアント側の AuthGuard に判定を委ねる。
  if (process.env.NEXT_PUBLIC_USE_MOCK === "true") {
    return NextResponse.next();
  }

  const cookieToken = request.cookies.get(TOKEN_COOKIE_NAME)?.value;
  const verifiedUser = cookieToken ? await verifyJwt(cookieToken) : null;

  if (pathname === "/login") {
    const response = NextResponse.next();
    if (!verifiedUser && cookieToken) {
      clearTokenCookie(response);
    }
    return response;
  }

  if (!verifiedUser) {
    logOperation(request, {
      action: "AUTH_UNAUTHORIZED",
      result: "DENIED",
      status: 307,
      metadata: {
        reason: cookieToken ? "INVALID_OR_EXPIRED_TOKEN" : "MISSING_TOKEN",
        redirectTo: "/login",
      },
    });
    const response = NextResponse.redirect(new URL("/login", request.url));
    if (cookieToken) {
      clearTokenCookie(response);
    }
    return response;
  }

  let account;
  try {
    account = await resolveActiveAccount(verifiedUser);
  } catch (error) {
    console.error("Proxy page account verification error:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }

  if (account.status !== "ok") {
    logOperation(request, {
      action: account.status === "locked" ? "AUTH_LOCKED_ACCESS" : "AUTH_UNAUTHORIZED",
      result: "DENIED",
      status: 307,
      actor: { id: verifiedUser.id, loginId: verifiedUser.login_id, role: verifiedUser.role },
      metadata: {
        reason: account.status === "locked" ? "ACCOUNT_LOCKED" : "ACCOUNT_NOT_FOUND",
        redirectTo: "/login",
      },
    });
    const response = NextResponse.redirect(new URL("/login", request.url));
    clearTokenCookie(response);
    return response;
  }

  const activeUser = account.user;

  // 管理者専用画面への一般社員アクセスはトップ画面へリダイレクトする（AI_SPECIFICATION.md 6.1）
  const isAdminOnlyPage =
    pathname === "/admin" || pathname.startsWith("/admin/") || pathname === "/employees/new";
  if (isAdminOnlyPage && activeUser.role !== "ADMIN") {
    logOperation(request, {
      action: "AUTH_FORBIDDEN",
      result: "DENIED",
      status: 307,
      actor: { id: activeUser.id, loginId: activeUser.login_id, role: activeUser.role },
      metadata: { reason: "ADMIN_REQUIRED", redirectTo: "/" },
    });
    const response = NextResponse.redirect(new URL("/", request.url));
    return refreshSlidingSessionIfNeeded(response, activeUser);
  }

  const response = NextResponse.next();
  return refreshSlidingSessionIfNeeded(response, activeUser);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|images/|uploads/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
