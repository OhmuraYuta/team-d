import { NextRequest, NextResponse } from "next/server";
import type { QueryResultRow } from "pg";
import { getAuthUser } from "@/lib/auth";
import { query } from "@/lib/db";
import type { ErrorResponse } from "@/lib/types/auth";

interface SkillRow extends QueryResultRow {
  id: string;
  name: string;
}

export async function GET(request: NextRequest) {
  const user = await getAuthUser(request);
  if (!user) {
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "UNAUTHORIZED",
        message: "認証が必要です。ログインしてください。",
      },
      { status: 401 }
    );
  }

  try {
    const result = await query<SkillRow>(
      `SELECT id, name
       FROM skills
       ORDER BY name, id`
    );

    return NextResponse.json(result.rows);
  } catch (error) {
    console.error("Skill list error:", error);
    return NextResponse.json<ErrorResponse>(
      {
        success: false,
        error: "INTERNAL_SERVER_ERROR",
        message: "スキル一覧の取得に失敗しました。",
      },
      { status: 500 }
    );
  }
}
