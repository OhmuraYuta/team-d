/**
 * 仕様: AI_SPECIFICATION.md 4.1「GET /auth/me」「POST /auth/logout」, 6.1「セッション管理とセキュリティ」
 *       docs/openapi.yaml /auth/me, /auth/logout
 */
import { SignJWT } from "jose";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as logoutRoute } from "@/app/api/v1/auth/logout/route";
import { GET as meRoute } from "@/app/api/v1/auth/me/route";
import { pool } from "@/lib/db";
import {
  insertEmployee,
  isPassThrough,
  loginAs,
  makeRequest,
  runMiddleware,
  send,
  tokenSetCookie,
  UUID_V7,
} from "../helpers";

async function expiredTokenCookie(id = "01900000-0000-7000-8000-000000000002") {
  const now = Math.floor(Date.now() / 1000);
  const token = await new SignJWT({
    id,
    employeeId: "EMP001",
    role: "EMPLOYEE",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(now - 3600)
    .setExpirationTime(now - 60)
    .sign(new TextEncoder().encode(process.env.JWT_SECRET));
  return `token=${token}`;
}

function expectClearedTokenCookie(res: Response, { production = false } = {}) {
  const setCookie = tokenSetCookie(res);
  expect(setCookie, "token Cookie を削除する Set-Cookie が返っていない").toBeDefined();
  expect(setCookie).toMatch(/^token=;/);
  expect(setCookie).toMatch(/;\s*Max-Age=0/i);
  expect(setCookie).toMatch(/;\s*HttpOnly/i);
  expect(setCookie).toMatch(/;\s*SameSite=Lax/i);
  expect(setCookie).toMatch(/;\s*Path=\//i);
  if (production) {
    expect(setCookie).toMatch(/;\s*Secure/i);
  } else {
    expect(setCookie).not.toMatch(/;\s*Secure/i);
  }
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("[4.1] GET /auth/me", () => {
  it("Cookie認証で 200 を返し、DBから最新のログイン中ユーザー情報を返却する", async () => {
    const id = await insertEmployee({
      loginId: "EMP001",
      lastName: "大村",
      firstName: "悠太",
      role: "ADMIN",
    });
    const cookie = await loginAs("EMP001");

    const res = await send(meRoute, "/api/v1/auth/me", { cookie });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      success: true,
      user: {
        id,
        employeeId: "EMP001",
        lastName: "大村",
        firstName: "悠太",
        role: "ADMIN",
      },
    });
    expect(body.user.id).toMatch(UUID_V7);
  });

  it("[openapi bearerAuth] Authorization: Bearer <JWT> でも 200 を返す", async () => {
    const id = await insertEmployee({
      loginId: "EMP002",
      lastName: "青木",
      firstName: "大隼",
      role: "EMPLOYEE",
    });
    const token = (await loginAs("EMP002")).slice("token=".length);

    const res = await send(meRoute, "/api/v1/auth/me", {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      user: {
        id,
        employeeId: "EMP002",
        lastName: "青木",
        firstName: "大隼",
        role: "EMPLOYEE",
      },
    });
  });

  it("トークン発行後にDB上の氏名・ロールが更新された場合、JWTではなくDBの最新値が返る", async () => {
    const id = await insertEmployee({
      loginId: "EMP001",
      lastName: "大村",
      firstName: "悠太",
      role: "EMPLOYEE",
    });
    const cookie = await loginAs("EMP001");

    await pool.query(
      `UPDATE employees SET last_name = '新姓', first_name = '新名', role = 'ADMIN' WHERE id = $1`,
      [id]
    );

    const res = await send(meRoute, "/api/v1/auth/me", { cookie });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      user: {
        id,
        employeeId: "EMP001",
        lastName: "新姓",
        firstName: "新名",
        role: "ADMIN",
      },
    });
  });

  it("Cookie なしは 401 UNAUTHORIZED を返し、token Cookie を削除する", async () => {
    const res = await send(meRoute, "/api/v1/auth/me");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      success: false,
      error: "UNAUTHORIZED",
      message: "認証が必要です。ログインしてください。",
    });
    expectClearedTokenCookie(res);
  });

  it("不正なトークンは 401 UNAUTHORIZED を返し、token Cookie を削除する", async () => {
    const res = await send(meRoute, "/api/v1/auth/me", { cookie: "token=invalid.jwt.token" });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      success: false,
      error: "UNAUTHORIZED",
      message: "認証が必要です。ログインしてください。",
    });
    expectClearedTokenCookie(res);
  });

  it("有効期限切れのトークンは 401 UNAUTHORIZED を返し、token Cookie を削除する", async () => {
    const res = await send(meRoute, "/api/v1/auth/me", {
      cookie: await expiredTokenCookie(),
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      success: false,
      error: "UNAUTHORIZED",
      message: "認証が必要です。ログインしてください。",
    });
    expectClearedTokenCookie(res);
  });

  it("トークン発行後に社員レコードがDBから削除された場合、401 UNAUTHORIZED と Cookie 削除を返す", async () => {
    const id = await insertEmployee({ loginId: "EMP001" });
    const cookie = await loginAs("EMP001");
    await pool.query(`DELETE FROM employees WHERE id = $1`, [id]);

    const res = await send(meRoute, "/api/v1/auth/me", { cookie });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      success: false,
      error: "UNAUTHORIZED",
      message: "認証が必要です。ログインしてください。",
    });
    expectClearedTokenCookie(res);
  });

  it("トークン発行後にアカウントがロックされた場合、403 ACCOUNT_LOCKED と Cookie 削除を返す", async () => {
    const id = await insertEmployee({ loginId: "EMP001" });
    const cookie = await loginAs("EMP001");
    await pool.query(`UPDATE employees SET is_locked = TRUE WHERE id = $1`, [id]);

    const res = await send(meRoute, "/api/v1/auth/me", { cookie });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      success: false,
      error: "ACCOUNT_LOCKED",
      message: "アカウントがロックされています。管理者に問い合わせてください。",
    });
    expectClearedTokenCookie(res);
  });
});

describe("[4.1] POST /auth/logout", () => {
  it("ミドルウェアは未認証でも /api/v1/auth/logout を通過させる", async () => {
    const res = await runMiddleware(makeRequest("/api/v1/auth/logout", { method: "POST" }));
    expect(isPassThrough(res)).toBe(true);
  });

  it("ログイン中の状態で呼ぶと 200 とログアウトメッセージを返し、token Cookie を削除する", async () => {
    await insertEmployee({ loginId: "EMP001" });
    const cookie = await loginAs("EMP001");

    const res = await send(logoutRoute, "/api/v1/auth/logout", { method: "POST", cookie });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      message: "ログアウトしました。",
    });
    expectClearedTokenCookie(res);
  });

  it("未ログイン（Cookie なし）で呼んでも冪等に 200 を返し、token Cookie を削除する", async () => {
    const res = await send(logoutRoute, "/api/v1/auth/logout", { method: "POST" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      message: "ログアウトしました。",
    });
    expectClearedTokenCookie(res);
  });

  it("有効期限切れのトークン付きで呼んでも冪等に 200 を返し、token Cookie を削除する", async () => {
    const res = await send(logoutRoute, "/api/v1/auth/logout", {
      method: "POST",
      cookie: await expiredTokenCookie(),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      message: "ログアウトしました。",
    });
    expectClearedTokenCookie(res);
  });

  it("[6.1] 本番環境 (NODE_ENV=production) では削除用 Cookie にも Secure 属性を付ける", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const res = await send(logoutRoute, "/api/v1/auth/logout", { method: "POST" });
    expect(res.status).toBe(200);
    expectClearedTokenCookie(res, { production: true });
  });
});
