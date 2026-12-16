import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { clearTokenCookie } from "@/lib/jwt";
import { logOperation } from "@/lib/operation-log";
import type { LogoutSuccessResponse } from "@/lib/types/auth";

export async function POST(request: NextRequest) {
  const actor = request ? await getAuthUser(request).catch(() => null) : null;
  if (request) {
    logOperation(request, {
      action: "AUTH_LOGOUT",
      result: "SUCCESS",
      status: 200,
      actor: actor ? { id: actor.id, loginId: actor.login_id, role: actor.role } : null,
      targetType: actor ? "employee" : null,
      targetId: actor ? actor.id : null,
    });
  }
  const response = NextResponse.json<LogoutSuccessResponse>(
    {
      success: true,
      message: "ログアウトしました。",
    },
    { status: 200 }
  );
  return clearTokenCookie(response);
}
