import { NextRequest, NextResponse } from "next/server";
import type { QueryResultRow } from "pg";
import { uuidv7 } from "uuidv7";
import { getAuthUser, resolveActiveAccount } from "@/lib/auth";
import { query } from "@/lib/db";
import { clearTokenCookie } from "@/lib/jwt";
import { THANK_YOU_MESSAGE_MAX_LENGTH } from "@/lib/messages";
import { logOperation } from "@/lib/operation-log";
import type { ErrorResponse } from "@/lib/types/auth";
import { isUuidV7 } from "@/lib/uuid";

interface CreatedMessageRow extends QueryResultRow {
  id: string;
}

function errorResponse(error: string, message: string, status: number) {
  return NextResponse.json<ErrorResponse>({ success: false, error, message }, { status });
}

export async function POST(request: NextRequest) {
  const jwtUser = await getAuthUser(request);
  if (!jwtUser) {
    return errorResponse("UNAUTHORIZED", "認証が必要です。ログインしてください。", 401);
  }

  let account;
  try {
    account = await resolveActiveAccount(jwtUser);
  } catch (error) {
    console.error("Message account verification error:", error);
    return errorResponse("INTERNAL_SERVER_ERROR", "メッセージの送信に失敗しました。", 500);
  }

  if (account.status === "not_found") {
    const response = errorResponse("UNAUTHORIZED", "認証が必要です。ログインしてください。", 401);
    clearTokenCookie(response);
    return response;
  }

  if (account.status === "locked") {
    const response = errorResponse(
      "ACCOUNT_LOCKED",
      "アカウントがロックされています。管理者に問い合わせてください。",
      403
    );
    clearTokenCookie(response);
    return response;
  }

  const user = account.user;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("BAD_REQUEST", "リクエストボディが不正です。", 400);
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return errorResponse("BAD_REQUEST", "リクエストボディが不正です。", 400);
  }

  const { receiverId, content } = body as Record<string, unknown>;
  if (!isUuidV7(receiverId)) {
    return errorResponse("BAD_REQUEST", "receiverIdには有効なUUIDv7を指定してください。", 400);
  }
  if (receiverId.toLowerCase() === user.id.toLowerCase()) {
    return errorResponse(
      "BAD_REQUEST",
      "自分自身にありがとうメッセージを送信することはできません。",
      400
    );
  }
  if (typeof content !== "string" || content.trim().length === 0) {
    return errorResponse("BAD_REQUEST", "contentは必須です。", 400);
  }
  const trimmedContent = content.trim();
  if (trimmedContent.length > THANK_YOU_MESSAGE_MAX_LENGTH) {
    return errorResponse(
      "BAD_REQUEST",
      `contentは${THANK_YOU_MESSAGE_MAX_LENGTH}文字以内で入力してください。`,
      400
    );
  }

  const messageId = uuidv7();
  try {
    const result = await query<CreatedMessageRow>(
      `INSERT INTO thank_you_messages (id, sender_id, receiver_id, content)
       SELECT $1, $2, e.id, $4
       FROM employees e
       WHERE e.id = $3
       RETURNING id`,
      [messageId, user.id, receiverId, trimmedContent]
    );

    if (result.rowCount === 0) {
      return errorResponse("NOT_FOUND", "送信先の社員が見つかりません。", 404);
    }

    logOperation(request, {
      action: "MESSAGE_SEND",
      result: "SUCCESS",
      status: 201,
      actor: { id: user.id, loginId: user.login_id, role: user.role },
      targetType: "message",
      targetId: messageId,
      metadata: { receiverId },
    });

    return NextResponse.json({ success: true, messageId }, { status: 201 });
  } catch (error) {
    console.error("Message send error:", error);
    return errorResponse("INTERNAL_SERVER_ERROR", "メッセージの送信に失敗しました。", 500);
  }
}
