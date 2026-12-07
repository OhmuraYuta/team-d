import { NextResponse } from "next/server";
import { clearTokenCookie } from "@/lib/jwt";
import type { LogoutSuccessResponse } from "@/lib/types/auth";

export async function POST() {
  const response = NextResponse.json<LogoutSuccessResponse>(
    {
      success: true,
      message: "ログアウトしました。",
    },
    { status: 200 }
  );
  return clearTokenCookie(response);
}
