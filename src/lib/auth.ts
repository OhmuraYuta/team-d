import { NextRequest, NextResponse } from "next/server";
import type { QueryResultRow } from "pg";
import { query } from "./db";
import { clearTokenCookie, TOKEN_COOKIE_NAME, VerifiedJwtPayload, verifyJwt } from "./jwt";
import { logOperation } from "./operation-log";
import { ErrorResponse, JwtCustomPayload, Role } from "./types/auth";
import { isUuidV7 } from "./uuid";

interface ActiveEmployeeRow extends QueryResultRow {
  id: string;
  login_id: string;
  role: Role;
  is_locked: boolean;
}

export type ActiveAccountResult =
  { status: "ok"; user: VerifiedJwtPayload } | { status: "not_found" } | { status: "locked" };

/**
 * 検証済み JWT のユーザーIDをもとに DB 上の最新の社員状態（存在・ロック・ロール）を照会します。
 */
export async function resolveActiveAccount(
  jwtUser: VerifiedJwtPayload
): Promise<ActiveAccountResult> {
  if (!isUuidV7(jwtUser.id)) {
    return { status: "not_found" };
  }

  const result = await query<ActiveEmployeeRow>(
    `SELECT id, login_id, role, is_locked
     FROM employees
     WHERE id = $1`,
    [jwtUser.id]
  );

  if (result.rows.length === 0) {
    return { status: "not_found" };
  }

  const row = result.rows[0];
  if (row.is_locked) {
    return { status: "locked" };
  }

  return {
    status: "ok",
    user: {
      id: row.id,
      login_id: row.login_id,
      role: row.role,
      exp: jwtUser.exp,
      iat: jwtUser.iat,
    },
  };
}

/**
 * リクエストからJWTトークンを取り出して検証し、ユーザー情報を返します。
 * Cookie (token) または Authorization: Bearer <token> の両方に対応します。
 */
export async function getAuthUser(request: NextRequest): Promise<VerifiedJwtPayload | null> {
  let token = request.cookies.get(TOKEN_COOKIE_NAME)?.value;

  if (!token) {
    const authHeader = request.headers.get("authorization");
    if (authHeader) {
      token = authHeader.trim();
      // "Bearer " または "bearer " を複数回あっても除去
      token = token.replace(/^(Bearer\s+)+/i, "").trim();
      // "token=" がついていたら除去
      token = token.replace(/^token=/i, "").trim();
      // 前後のクォートを除去
      token = token.replace(/^["']|["']$/g, "").trim();
    }
  }

  if (!token) {
    return null;
  }

  return verifyJwt(token);
}

export type AuthResult =
  | { user: JwtCustomPayload; errorResponse: null }
  | { user: null; errorResponse: NextResponse<ErrorResponse> };

/**
 * 管理者（ADMIN）権限を要求します（proxy.ts に加えた多層防御）。
 * 未認証・削除済みの場合は 401、ロック済みの場合は 403 ACCOUNT_LOCKED、
 * 管理者権限がない場合は 403 FORBIDDEN の NextResponse を返します。
 */
export async function requireAdmin(request: NextRequest): Promise<AuthResult> {
  const jwtUser = await getAuthUser(request);

  if (!jwtUser) {
    logOperation(request, {
      action: "AUTH_UNAUTHORIZED",
      result: "DENIED",
      status: 401,
      metadata: { reason: "MISSING_OR_INVALID_TOKEN" },
    });
    return {
      user: null,
      errorResponse: NextResponse.json<ErrorResponse>(
        {
          success: false,
          error: "UNAUTHORIZED",
          message: "認証が必要です。ログインしてください。",
        },
        { status: 401 }
      ),
    };
  }

  const account = await resolveActiveAccount(jwtUser);
  if (account.status === "not_found") {
    logOperation(request, {
      action: "AUTH_UNAUTHORIZED",
      result: "DENIED",
      status: 401,
      actor: { id: jwtUser.id, loginId: jwtUser.login_id, role: jwtUser.role },
      metadata: { reason: "ACCOUNT_NOT_FOUND" },
    });
    const response = NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "UNAUTHORIZED",
        message: "認証が必要です。ログインしてください。",
      },
      { status: 401 }
    );
    clearTokenCookie(response);
    return { user: null, errorResponse: response };
  }

  if (account.status === "locked") {
    logOperation(request, {
      action: "AUTH_LOCKED_ACCESS",
      result: "DENIED",
      status: 403,
      actor: { id: jwtUser.id, loginId: jwtUser.login_id, role: jwtUser.role },
      metadata: { reason: "ACCOUNT_LOCKED" },
    });
    const response = NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "ACCOUNT_LOCKED",
        message: "アカウントがロックされています。管理者に問い合わせてください。",
      },
      { status: 403 }
    );
    clearTokenCookie(response);
    return { user: null, errorResponse: response };
  }

  if (account.user.role !== "ADMIN") {
    logOperation(request, {
      action: "AUTH_FORBIDDEN",
      result: "DENIED",
      status: 403,
      actor: { id: account.user.id, loginId: account.user.login_id, role: account.user.role },
      metadata: { reason: "ADMIN_REQUIRED" },
    });
    return {
      user: null,
      errorResponse: NextResponse.json<ErrorResponse>(
        {
          success: false,
          error: "FORBIDDEN",
          message: "管理者権限が必要です。",
        },
        { status: 403 }
      ),
    };
  }

  return { user: account.user, errorResponse: null };
}
