import { NextRequest, NextResponse } from "next/server";
import type { QueryResultRow } from "pg";
import { uuidv7 } from "uuidv7";
import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { getMasterConfig, MASTER_NAME_MAX_LENGTH } from "@/lib/masters";
import { logOperation } from "@/lib/operation-log";
import type { ErrorResponse } from "@/lib/types/auth";

interface MasterRow extends QueryResultRow {
  id: string;
  name: string;
}

function badRequest(message: string) {
  return NextResponse.json<ErrorResponse>(
    { success: false, error: "BAD_REQUEST", message },
    { status: 400 }
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasPgCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === code
  );
}

export async function POST(request: NextRequest, context: { params: Promise<{ type: string }> }) {
  const authResult = await requireAdmin(request);
  if (authResult.errorResponse) return authResult.errorResponse;

  const { type } = await context.params;
  const config = getMasterConfig(type);
  if (!config) {
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "NOT_FOUND",
        message: "指定されたマスタ種別は存在しません。",
      },
      { status: 404 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("リクエストボディが不正です。");
  }

  if (!isPlainObject(body)) {
    return badRequest("リクエストボディが不正です。");
  }

  const rawName = body.name;
  if (typeof rawName !== "string") {
    return badRequest(`${config.label}名を入力してください。`);
  }

  const name = rawName.trim();
  if (name.length === 0) {
    return badRequest(`${config.label}名を入力してください。`);
  }
  if (name.length > MASTER_NAME_MAX_LENGTH) {
    return badRequest(`${config.label}名は${MASTER_NAME_MAX_LENGTH}文字以内で入力してください。`);
  }

  try {
    const id = uuidv7();
    const result = await query<MasterRow>(
      `INSERT INTO ${config.table} (id, name) VALUES ($1, $2) RETURNING id, name`,
      [id, name]
    );

    const createdItem = result.rows[0];
    logOperation(request, {
      action: "ADMIN_MASTER_CREATE",
      result: "SUCCESS",
      status: 201,
      actor: {
        id: authResult.user.id,
        loginId: authResult.user.login_id,
        role: authResult.user.role,
      },
      targetType: `master_${config.table}`,
      targetId: createdItem.id,
      metadata: {
        masterType: config.table,
        name: createdItem.name,
      },
    });

    return NextResponse.json(
      {
        success: true,
        item: createdItem,
        message: `${config.label}を登録しました。`,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    if (hasPgCode(error, "23505")) {
      return NextResponse.json<ErrorResponse>(
        {
          success: false,
          error: "CONFLICT",
          message: `同じ名称の${config.label}が既に登録されています。`,
        },
        { status: 409 }
      );
    }

    console.error(`Master create error (${config.table}):`, error);
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "INTERNAL_SERVER_ERROR",
        message: `${config.label}の登録に失敗しました。`,
      },
      { status: 500 }
    );
  }
}
