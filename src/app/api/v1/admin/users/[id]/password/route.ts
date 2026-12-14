import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { validateNewPassword } from "@/lib/password";
import type { ErrorResponse, PasswordChangeSuccessResponse } from "@/lib/types/auth";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_FIELDS = new Set(["newPassword"]);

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

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await requireAdmin(request);
  if (authResult.errorResponse) return authResult.errorResponse;

  const { id } = await params;
  if (!uuidPattern.test(id)) {
    return badRequest("社員IDは有効なUUIDで指定してください。");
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

  const passwordError = validateNewPassword(body.newPassword);
  if (passwordError) {
    return badRequest(passwordError);
  }

  try {
    const newPasswordHash = await bcrypt.hash(body.newPassword as string, 10);
    const result = await query<{ id: string }>(
      `UPDATE employees
       SET password_hash = $1,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING id`,
      [newPasswordHash, id]
    );

    if (result.rowCount === 0) {
      return NextResponse.json<ErrorResponse>(
        {
          success: false,
          error: "NOT_FOUND",
          message: "指定された社員が見つかりません。",
        },
        { status: 404 }
      );
    }

    return NextResponse.json<PasswordChangeSuccessResponse>(
      {
        success: true,
        message: "パスワードを変更しました。",
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Admin change password error:", error);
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
