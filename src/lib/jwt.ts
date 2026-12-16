import { NextResponse } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { JwtCustomPayload } from "./types/auth";

function getEncodedSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not set in environment variables");
  }
  return new TextEncoder().encode(secret);
}

export const TOKEN_COOKIE_NAME = "token";
export const TOKEN_MAX_AGE_SECONDS = 30 * 60; // 30分 (1800秒)
export const TOKEN_SLIDING_THRESHOLD_SECONDS = 15 * 60; // 15分 (900秒)

export type VerifiedJwtPayload = JwtCustomPayload & {
  exp?: number;
  iat?: number;
};

/**
 * JWT トークンを生成して署名します (有効期間: 30分)
 */
export async function signJwt(payload: JwtCustomPayload): Promise<string> {
  return new SignJWT({
    id: payload.id,
    login_id: payload.login_id,
    role: payload.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30m")
    .sign(getEncodedSecret());
}

/**
 * JWT トークンを検証し、ペイロードを取り出します
 */
export async function verifyJwt(token: string): Promise<VerifiedJwtPayload | null> {
  const encodedSecret = getEncodedSecret();
  try {
    const { payload } = await jwtVerify(token, encodedSecret);
    if (
      typeof payload.id !== "string" ||
      typeof payload.login_id !== "string" ||
      (payload.role !== "EMPLOYEE" && payload.role !== "ADMIN")
    ) {
      return null;
    }
    return {
      id: payload.id,
      login_id: payload.login_id,
      role: payload.role,
      exp: payload.exp,
      iat: payload.iat,
    };
  } catch {
    return null;
  }
}

/**
 * レスポンスに token Cookie を設定します
 */
export function setTokenCookie(response: NextResponse, token: string): NextResponse {
  response.cookies.set({
    name: TOKEN_COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: TOKEN_MAX_AGE_SECONDS,
  });
  return response;
}

/**
 * 残り有効期限が閾値未満の場合に新しい JWT を発行して Cookie を更新します
 */
export async function refreshSlidingSessionIfNeeded(
  response: NextResponse,
  user: VerifiedJwtPayload
): Promise<NextResponse> {
  if (typeof user.exp !== "number") {
    return response;
  }

  const now = Math.floor(Date.now() / 1000);
  const remainingSeconds = user.exp - now;

  if (remainingSeconds < TOKEN_SLIDING_THRESHOLD_SECONDS) {
    const newToken = await signJwt({
      id: user.id,
      login_id: user.login_id,
      role: user.role,
    });
    setTokenCookie(response, newToken);
  }

  return response;
}

/**
 * レスポンスに token Cookie を即時削除する Set-Cookie ヘッダーを設定します
 */
export function clearTokenCookie(response: NextResponse): NextResponse {
  response.cookies.set({
    name: TOKEN_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
