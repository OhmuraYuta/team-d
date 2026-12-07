import { NextRequest, NextResponse } from "next/server";
import type { QueryResultRow } from "pg";
import { getAuthUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { clearTokenCookie } from "@/lib/jwt";
import type { AuthMeSuccessResponse, ErrorResponse, Role } from "@/lib/types/auth";

interface EmployeeMeRow extends QueryResultRow {
  id: string;
  login_id: string;
  last_name: string;
  first_name: string;
  role: Role;
  is_locked: boolean;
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

export async function GET(request: NextRequest) {
  const jwtUser = await getAuthUser(request);
  if (!jwtUser) {
    return unauthorizedWithClearedCookie();
  }

  try {
    const result = await query<EmployeeMeRow>(
      `SELECT id, login_id, last_name, first_name, role, is_locked
       FROM employees
       WHERE id = $1`,
      [jwtUser.id]
    );

    if (result.rows.length === 0) {
      return unauthorizedWithClearedCookie();
    }

    const row = result.rows[0];

    if (row.is_locked) {
      const response = NextResponse.json<ErrorResponse>(
        {
          success: false,
          error: "ACCOUNT_LOCKED",
          message: "アカウントがロックされています。管理者に問い合わせてください。",
        },
        { status: 403 }
      );
      return clearTokenCookie(response);
    }

    return NextResponse.json<AuthMeSuccessResponse>(
      {
        success: true,
        user: {
          id: row.id,
          employeeId: row.login_id,
          lastName: row.last_name,
          firstName: row.first_name,
          role: row.role,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Auth me error:", error);
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "INTERNAL_SERVER_ERROR",
        message: "サーバー内部でエラーが発生しました。",
      },
      { status: 500 }
    );
  }
}
