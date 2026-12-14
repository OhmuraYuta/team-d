import { NextRequest, NextResponse } from "next/server";
import type { QueryResultRow } from "pg";
import { requireAdmin } from "@/lib/auth";
import { pool, query } from "@/lib/db";
import { getMasterConfig, MASTER_NAME_MAX_LENGTH } from "@/lib/masters";
import type { ErrorResponse } from "@/lib/types/auth";

const uuidV7Pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

function notFound(message: string) {
  return NextResponse.json<ErrorResponse>(
    { success: false, error: "NOT_FOUND", message },
    { status: 404 }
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

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ type: string; id: string }> }
) {
  const authResult = await requireAdmin(request);
  if (authResult.errorResponse) return authResult.errorResponse;

  const { type, id } = await context.params;
  const config = getMasterConfig(type);
  if (!config) {
    return notFound("指定されたマスタ種別は存在しません。");
  }

  if (!uuidV7Pattern.test(id)) {
    return badRequest("IDには有効なUUIDv7を指定してください。");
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
    const result = await query<MasterRow>(
      `UPDATE ${config.table} SET name = $1 WHERE id = $2 RETURNING id, name`,
      [name, id]
    );

    if (result.rows.length === 0) {
      return notFound(`指定された${config.label}が見つかりません。`);
    }

    return NextResponse.json({
      success: true,
      item: result.rows[0],
      message: `${config.label}を更新しました。`,
    });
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

    console.error(`Master update error (${config.table}):`, error);
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "INTERNAL_SERVER_ERROR",
        message: `${config.label}の更新に失敗しました。`,
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ type: string; id: string }> }
) {
  const authResult = await requireAdmin(request);
  if (authResult.errorResponse) return authResult.errorResponse;

  const { type, id } = await context.params;
  const config = getMasterConfig(type);
  if (!config) {
    return notFound("指定されたマスタ種別は存在しません。");
  }

  if (!uuidV7Pattern.test(id)) {
    return badRequest("IDには有効なUUIDv7を指定してください。");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const existing = await client.query<{ id: string }>(
      `SELECT id FROM ${config.table} WHERE id = $1 FOR UPDATE`,
      [id]
    );
    if (existing.rows.length === 0) {
      await client.query("ROLLBACK");
      return notFound(`指定された${config.label}が見つかりません。`);
    }

    const usedByLabels: string[] = [];
    for (const ref of config.references) {
      const refCheck = await client.query(
        `SELECT 1 FROM ${ref.table} WHERE ${ref.column} = $1 LIMIT 1`,
        [id]
      );
      if (refCheck.rows.length > 0 && !usedByLabels.includes(ref.label)) {
        usedByLabels.push(ref.label);
      }
    }

    if (usedByLabels.length > 0) {
      await client.query("ROLLBACK");
      return NextResponse.json<ErrorResponse>(
        {
          success: false,
          error: "CONFLICT",
          message: `この${config.label}は${usedByLabels.join("・")}に使用されているため削除できません。`,
        },
        { status: 409 }
      );
    }

    await client.query(`DELETE FROM ${config.table} WHERE id = $1`, [id]);
    await client.query("COMMIT");

    return new NextResponse(null, { status: 204 });
  } catch (error: unknown) {
    await client.query("ROLLBACK").catch(() => {});

    if (hasPgCode(error, "23503")) {
      return NextResponse.json<ErrorResponse>(
        {
          success: false,
          error: "CONFLICT",
          message: `この${config.label}は他データに使用されているため削除できません。`,
        },
        { status: 409 }
      );
    }

    console.error(`Master delete error (${config.table}):`, error);
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "INTERNAL_SERVER_ERROR",
        message: `${config.label}の削除に失敗しました。`,
      },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
