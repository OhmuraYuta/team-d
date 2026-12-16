import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import type { QueryResultRow } from "pg";
import { getAuthUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { clearTokenCookie } from "@/lib/jwt";
import { logOperation } from "@/lib/operation-log";
import { validateNewPassword } from "@/lib/password";
import type { ErrorResponse, PasswordChangeSuccessResponse } from "@/lib/types/auth";

interface EmployeePasswordRow extends QueryResultRow {
  id: string;
  password_hash: string;
  is_locked: boolean;
}

const ALLOWED_FIELDS = new Set(["currentPassword", "newPassword"]);

function badRequest(message: string, error = "BAD_REQUEST"): NextResponse<ErrorResponse> {
  return NextResponse.json<ErrorResponse>(
    {
      success: false,
      error,
      message,
    },
    { status: 400 }
  );
}

function unauthorizedWithClearedCookie(): NextResponse<ErrorResponse> {
  const response = NextResponse.json<ErrorResponse>(
    {
      success: false,
      error: "UNAUTHORIZED",
      message: "認証が必要です。ログインしてください。",
    },
    { status: 401 }
  );
  return clearTokenCookie(response) as NextResponse<ErrorResponse>;
}

function lockedWithClearedCookie(): NextResponse<ErrorResponse> {
  const response = NextResponse.json<ErrorResponse>(
    {
      success: false,
      error: "ACCOUNT_LOCKED",
      message: "アカウントがロックされています。管理者に問い合わせてください。",
    },
    { status: 403 }
  );
  return clearTokenCookie(response) as NextResponse<ErrorResponse>;
}

export async function PUT(request: NextRequest) {
  const jwtUser = await getAuthUser(request);
  if (!jwtUser) {
    logOperation(request, {
      action: "AUTH_UNAUTHORIZED",
      result: "DENIED",
      status: 401,
      metadata: { reason: "MISSING_OR_INVALID_TOKEN" },
    });
    return unauthorizedWithClearedCookie();
  }

  try {
    const authCheck = await query<EmployeePasswordRow>(
      `SELECT id, password_hash, is_locked FROM employees WHERE id = $1`,
      [jwtUser.id]
    );
    if (authCheck.rows.length === 0) {
      logOperation(request, {
        action: "AUTH_UNAUTHORIZED",
        result: "DENIED",
        status: 401,
        actor: { id: jwtUser.id, loginId: jwtUser.login_id, role: jwtUser.role },
        metadata: { reason: "ACCOUNT_NOT_FOUND" },
      });
      return unauthorizedWithClearedCookie();
    }
    const employee = authCheck.rows[0];
    if (employee.is_locked) {
      logOperation(request, {
        action: "AUTH_LOCKED_ACCESS",
        result: "DENIED",
        status: 403,
        actor: { id: jwtUser.id, loginId: jwtUser.login_id, role: jwtUser.role },
        targetType: "employee",
        targetId: jwtUser.id,
        metadata: { reason: "ACCOUNT_LOCKED" },
      });
      return lockedWithClearedCookie();
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return badRequest("リクエスト形式が不正です。");
    }

    if (typeof rawBody !== "object" || rawBody === null || Array.isArray(rawBody)) {
      return badRequest("リクエスト形式が不正です。");
    }

    const body = rawBody as Record<string, unknown>;
    const unknownKeys = Object.keys(body).filter((key) => !ALLOWED_FIELDS.has(key));
    if (unknownKeys.length > 0) {
      return badRequest("指定できない項目が含まれています。");
    }

    const { currentPassword, newPassword } = body;
    if (typeof currentPassword !== "string" || currentPassword === "") {
      return badRequest("現在のパスワードを入力してください。");
    }

    const passwordError = validateNewPassword(newPassword);
    if (passwordError) {
      return badRequest(passwordError);
    }

    const isCurrentValid = await bcrypt.compare(currentPassword, employee.password_hash);
    if (!isCurrentValid) {
      logOperation(request, {
        action: "AUTH_PASSWORD_CHANGE",
        result: "FAILURE",
        status: 400,
        actor: { id: jwtUser.id, loginId: jwtUser.login_id, role: jwtUser.role },
        targetType: "employee",
        targetId: jwtUser.id,
        metadata: { reason: "INVALID_CURRENT_PASSWORD" },
      });
      return badRequest("現在のパスワードが正しくありません。", "INVALID_CURRENT_PASSWORD");
    }

    if (currentPassword === newPassword) {
      return badRequest("新しいパスワードは現在のパスワードと異なるものを指定してください。");
    }

    const newPasswordHash = await bcrypt.hash(newPassword as string, 10);
    const updated = await query<{ id: string }>(
      `UPDATE employees
       SET password_hash = $1,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING id`,
      [newPasswordHash, jwtUser.id]
    );

    if (updated.rows.length === 0) {
      return unauthorizedWithClearedCookie();
    }

    logOperation(request, {
      action: "AUTH_PASSWORD_CHANGE",
      result: "SUCCESS",
      status: 200,
      actor: { id: jwtUser.id, loginId: jwtUser.login_id, role: jwtUser.role },
      targetType: "employee",
      targetId: jwtUser.id,
    });

    return NextResponse.json<PasswordChangeSuccessResponse>(
      {
        success: true,
        message: "パスワードを変更しました。",
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Change own password error:", error);
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "INTERNAL_SERVER_ERROR",
        message: "パスワードの変更に失敗しました。",
      },
      { status: 500 }
    );
  }
}
