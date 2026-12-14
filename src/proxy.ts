import { NextRequest, NextResponse } from "next/server";
import { resolveActiveAccount } from "@/lib/auth";
import {
  clearTokenCookie,
  refreshSlidingSessionIfNeeded,
  TOKEN_COOKIE_NAME,
  verifyJwt,
} from "@/lib/jwt";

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
    const response = NextResponse.redirect(new URL("/login", request.url));
    clearTokenCookie(response);
    return response;
  }

  const activeUser = account.user;

  // 管理者専用画面への一般社員アクセスはトップ画面へリダイレクトする（AI_SPECIFICATION.md 6.1）
  const isAdminOnlyPage =
    pathname === "/admin" || pathname.startsWith("/admin/") || pathname === "/employees/new";
  if (isAdminOnlyPage && activeUser.role !== "ADMIN") {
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
