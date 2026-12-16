import { NextRequest, NextResponse } from "next/server";
import type { QueryResultRow } from "pg";
import { getAuthUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { clearTokenCookie } from "@/lib/jwt";
import { logOperation } from "@/lib/operation-log";
import type { ErrorResponse } from "@/lib/types/auth";

interface EmployeeLockRow extends QueryResultRow {
  id: string;
  is_locked: boolean;
}

interface UpdatedProfileRow extends QueryResultRow {
  self_pr: string;
  hobby_info: string;
}

interface ProfileSuccessResponse {
  success: true;
  selfPR: string;
  hobbyInfo: string;
  message: string;
}

const MAX_SELF_PR_LENGTH = 1000;
const MAX_HOBBY_INFO_LENGTH = 500;
const ALLOWED_FIELDS = new Set(["selfPR", "hobbyInfo"]);

function badRequest(message: string): NextResponse<ErrorResponse> {
  return NextResponse.json<ErrorResponse>(
    {
      success: false,
      error: "BAD_REQUEST",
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

function normalizeProfileField(
  rawValue: unknown,
  label: string,
  maxLength: number
): { ok: true; value: string | null } | { ok: false; message: string } {
  if (rawValue === null) {
    return { ok: true, value: null };
  }
  if (typeof rawValue !== "string") {
    return { ok: false, message: `${label}は文字列で指定してください。` };
  }
  const trimmed = rawValue.trim();
  if (trimmed.length > maxLength) {
    return { ok: false, message: `${label}は${maxLength}文字以内で入力してください。` };
  }
  return { ok: true, value: trimmed === "" ? null : trimmed };
}

export async function PATCH(request: NextRequest) {
  const jwtUser = await getAuthUser(request);
  if (!jwtUser) {
    return unauthorizedWithClearedCookie();
  }

  try {
    const authCheck = await query<EmployeeLockRow>(
      `SELECT id, is_locked FROM employees WHERE id = $1`,
      [jwtUser.id]
    );
    if (authCheck.rows.length === 0) {
      return unauthorizedWithClearedCookie();
    }
    if (authCheck.rows[0].is_locked) {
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
      return badRequest("更新できない項目が含まれています。");
    }

    const hasSelfPR = Object.prototype.hasOwnProperty.call(body, "selfPR") && body.selfPR !== undefined;
    const hasHobbyInfo =
      Object.prototype.hasOwnProperty.call(body, "hobbyInfo") && body.hobbyInfo !== undefined;

    if (!hasSelfPR && !hasHobbyInfo) {
      return badRequest("更新する項目を1つ以上指定してください。");
    }

    const setClauses: string[] = [];
    const params: unknown[] = [];

    if (hasSelfPR) {
      const normalized = normalizeProfileField(body.selfPR, "自己PR", MAX_SELF_PR_LENGTH);
      if (!normalized.ok) {
        return badRequest(normalized.message);
      }
      params.push(normalized.value);
      setClauses.push(`self_pr = $${params.length}`);
    }

    if (hasHobbyInfo) {
      const normalized = normalizeProfileField(body.hobbyInfo, "趣味情報", MAX_HOBBY_INFO_LENGTH);
      if (!normalized.ok) {
        return badRequest(normalized.message);
      }
      params.push(normalized.value);
      setClauses.push(`hobby_info = $${params.length}`);
    }

    setClauses.push("updated_at = CURRENT_TIMESTAMP");
    params.push(jwtUser.id);

    const updated = await query<UpdatedProfileRow>(
      `UPDATE employees
       SET ${setClauses.join(", ")}
       WHERE id = $${params.length}
       RETURNING COALESCE(self_pr, '') AS self_pr, COALESCE(hobby_info, '') AS hobby_info`,
      params
    );

    if (updated.rows.length === 0) {
      return unauthorizedWithClearedCookie();
    }

    const row = updated.rows[0];
    const updatedFields: string[] = [];
    if (hasSelfPR) updatedFields.push("selfPR");
    if (hasHobbyInfo) updatedFields.push("hobbyInfo");
    logOperation(request, {
      action: "EMPLOYEE_PROFILE_UPDATE",
      result: "SUCCESS",
      status: 200,
      actor: { id: jwtUser.id, loginId: jwtUser.login_id, role: jwtUser.role },
      targetType: "employee",
      targetId: jwtUser.id,
      metadata: { updatedFields },
    });

    return NextResponse.json<ProfileSuccessResponse>(
      {
        success: true,
        selfPR: row.self_pr,
        hobbyInfo: row.hobby_info,
        message: "プロフィールを更新しました。",
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Update my profile error:", error);
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "INTERNAL_SERVER_ERROR",
        message: "プロフィールの更新に失敗しました。",
      },
      { status: 500 }
    );
  }
}
