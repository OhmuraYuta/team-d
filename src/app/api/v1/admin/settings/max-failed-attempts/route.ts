import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { logOperation } from "@/lib/operation-log";
import { ErrorResponse } from "@/lib/types/auth";

const DEFAULT_MAX_FAILED_ATTEMPTS = 5;

interface UpdateMaxFailedAttemptsRequest {
  maxFailedAttempts?: unknown;
}

interface SettingRow {
  value: string;
}

export async function GET(request: NextRequest) {
  const authResult = await requireAdmin(request);
  if (authResult.errorResponse) return authResult.errorResponse;

  try {
    const result = await query<SettingRow>(
      `SELECT value FROM system_settings WHERE key = 'max_failed_attempts'`
    );

    let maxFailedAttempts = DEFAULT_MAX_FAILED_ATTEMPTS;
    if (result.rows.length > 0) {
      const parsed = Number(result.rows[0].value);
      if (Number.isSafeInteger(parsed) && parsed >= 1) {
        maxFailedAttempts = parsed;
      }
    }

    return NextResponse.json({ maxFailedAttempts });
  } catch (error) {
    console.error("Max failed attempts get error:", error);
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "INTERNAL_SERVER_ERROR",
        message: "サーバー内部エラーが発生しました。",
      },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  const authResult = await requireAdmin(request);
  if (authResult.errorResponse) return authResult.errorResponse;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "BAD_REQUEST",
        message: "リクエストボディが不正です。",
      },
      { status: 400 }
    );
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "BAD_REQUEST",
        message: "リクエストボディが不正です。",
      },
      { status: 400 }
    );
  }

  const { maxFailedAttempts } = body as UpdateMaxFailedAttemptsRequest;
  if (
    typeof maxFailedAttempts !== "number" ||
    !Number.isSafeInteger(maxFailedAttempts) ||
    maxFailedAttempts < 1
  ) {
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "BAD_REQUEST",
        message: "maxFailedAttemptsには1以上の整数を指定してください。",
      },
      { status: 400 }
    );
  }

  try {
    const currentResult = await query<SettingRow>(
      `SELECT value FROM system_settings WHERE key = 'max_failed_attempts'`
    );
    let previousMaxFailedAttempts = DEFAULT_MAX_FAILED_ATTEMPTS;
    if (currentResult.rows.length > 0) {
      const parsed = Number(currentResult.rows[0].value);
      if (Number.isSafeInteger(parsed) && parsed >= 1) {
        previousMaxFailedAttempts = parsed;
      }
    }

    await query(
      `INSERT INTO system_settings (key, value)
       VALUES ('max_failed_attempts', $1)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [String(maxFailedAttempts)]
    );

    logOperation(request, {
      action: "ADMIN_SETTING_MAX_FAILED_ATTEMPTS_UPDATE",
      result: "SUCCESS",
      status: 200,
      actor: {
        id: authResult.user.id,
        loginId: authResult.user.login_id,
        role: authResult.user.role,
      },
      targetType: "system_setting",
      targetId: null,
      metadata: {
        key: "max_failed_attempts",
        before: previousMaxFailedAttempts,
        after: maxFailedAttempts,
      },
    });

    return NextResponse.json({
      success: true,
      maxFailedAttempts,
      message: "ログイン失敗許容回数を変更しました。",
    });
  } catch (error) {
    console.error("Max failed attempts update error:", error);
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "INTERNAL_SERVER_ERROR",
        message: "サーバー内部エラーが発生しました。",
      },
      { status: 500 }
    );
  }
}
