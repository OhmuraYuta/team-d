/**
 * 仕様: AI_SPECIFICATION.md 2「ロールと権限」, 4.1「PUT /auth/password」, 4.4「PUT /admin/users/:id/password」
 *       docs/openapi.yaml /auth/password, /admin/users/{id}/password
 */
import { beforeEach, describe, expect, it } from "vitest";
import { PUT as adminChangePasswordRoute } from "@/app/api/v1/admin/users/[id]/password/route";
import { POST as loginRoute } from "@/app/api/v1/auth/login/route";
import { PUT as changeMyPasswordRoute } from "@/app/api/v1/auth/password/route";
import { pool } from "@/lib/db";
import { PASSWORD, insertEmployee, loginAs, send, tokenSetCookie } from "../helpers";

let empId: string;
let otherId: string;
let adminId: string;
let otherAdminId: string;
let empCookie: string;
let adminCookie: string;

beforeEach(async () => {
  empId = await insertEmployee({
    loginId: "EMP001",
    lastName: "大村",
    firstName: "悠太",
    role: "EMPLOYEE",
  });
  otherId = await insertEmployee({
    loginId: "EMP002",
    lastName: "青木",
    firstName: "大隼",
    role: "EMPLOYEE",
  });
  adminId = await insertEmployee({
    loginId: "EMP999",
    lastName: "管理",
    firstName: "太郎",
    role: "ADMIN",
  });
  otherAdminId = await insertEmployee({
    loginId: "EMP998",
    lastName: "管理",
    firstName: "花子",
    role: "ADMIN",
  });

  empCookie = await loginAs("EMP001");
  adminCookie = await loginAs("EMP999");
});

async function putMyPassword(
  options: {
    cookie?: string;
    headers?: Record<string, string>;
    body?: unknown;
    rawBody?: string;
  } = {}
) {
  return send(changeMyPasswordRoute, "/api/v1/auth/password", {
    method: "PUT",
    ...options,
  });
}

async function putAdminPassword(
  targetId: string,
  options: {
    cookie?: string;
    headers?: Record<string, string>;
    body?: unknown;
    rawBody?: string;
  } = {}
) {
  return send(adminChangePasswordRoute, `/api/v1/admin/users/${targetId}/password`, {
    method: "PUT",
    params: { id: targetId },
    ...options,
  });
}

describe("[4.1] PUT /auth/password（自身のパスワード変更）", () => {
  it("EMPLOYEE が自身のパスワードを変更でき、新しいパスワードでログイン可能・旧パスワードは不可・DBに平文保存されない", async () => {
    await pool.query(
      `UPDATE employees SET updated_at = updated_at - INTERVAL '1 hour' WHERE id = $1`,
      [empId]
    );
    const before = await pool.query<{ password_hash: string; updated_at: Date }>(
      `SELECT password_hash, updated_at FROM employees WHERE id = $1`,
      [empId]
    );

    const newPassword = "NewSecurePassword456";
    const res = await putMyPassword({
      cookie: empCookie,
      body: {
        currentPassword: PASSWORD,
        newPassword,
      },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      message: "パスワードを変更しました。",
    });

    const after = await pool.query<{ password_hash: string; updated_at: Date }>(
      `SELECT password_hash, updated_at FROM employees WHERE id = $1`,
      [empId]
    );
    expect(after.rows[0].password_hash).not.toBe(newPassword);
    expect(after.rows[0].password_hash).not.toBe(before.rows[0].password_hash);
    expect(after.rows[0].updated_at.getTime()).toBeGreaterThan(before.rows[0].updated_at.getTime());

    // 旧パスワードではログイン不可、新パスワードでログイン可能
    const oldLogin = await send(loginRoute, "/api/v1/auth/login", {
      method: "POST",
      body: { employeeId: "EMP001", password: PASSWORD },
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await send(loginRoute, "/api/v1/auth/login", {
      method: "POST",
      body: { employeeId: "EMP001", password: newPassword },
    });
    expect(newLogin.status).toBe(200);

    // 他社員のパスワードは影響を受けない
    const otherLogin = await send(loginRoute, "/api/v1/auth/login", {
      method: "POST",
      body: { employeeId: "EMP002", password: PASSWORD },
    });
    expect(otherLogin.status).toBe(200);
  });

  it("ADMIN も PUT /auth/password で自身のパスワードを変更できる", async () => {
    const newPassword = "AdminOwnNewPass789";
    const res = await putMyPassword({
      cookie: adminCookie,
      body: {
        currentPassword: PASSWORD,
        newPassword,
      },
    });
    expect(res.status).toBe(200);

    const loginRes = await send(loginRoute, "/api/v1/auth/login", {
      method: "POST",
      body: { employeeId: "EMP999", password: newPassword },
    });
    expect(loginRes.status).toBe(200);
  });

  it("現在のパスワードが一致しない場合は 400 INVALID_CURRENT_PASSWORD を返し、DBは更新しない", async () => {
    const res = await putMyPassword({
      cookie: empCookie,
      body: {
        currentPassword: "WrongCurrentPassword",
        newPassword: "NewSecurePassword456",
      },
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toMatchObject({
      success: false,
      error: "INVALID_CURRENT_PASSWORD",
    });

    const loginRes = await send(loginRoute, "/api/v1/auth/login", {
      method: "POST",
      body: { employeeId: "EMP001", password: PASSWORD },
    });
    expect(loginRes.status).toBe(200);
  });

  it("新しいパスワードが現在のパスワードと同一の場合は 400 BAD_REQUEST", async () => {
    const res = await putMyPassword({
      cookie: empCookie,
      body: {
        currentPassword: PASSWORD,
        newPassword: PASSWORD,
      },
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ success: false, error: "BAD_REQUEST" });
  });

  it("バリデーションエラー（8文字未満・128文字超・空白のみ・必須欠落・許可外フィールド・JSON不正）は 400", async () => {
    const invalidBodies: unknown[] = [
      { currentPassword: PASSWORD, newPassword: "short77" },
      { currentPassword: PASSWORD, newPassword: "a".repeat(129) },
      { currentPassword: PASSWORD, newPassword: "        " },
      { currentPassword: "", newPassword: "NewSecurePassword456" },
      { newPassword: "NewSecurePassword456" },
      { currentPassword: PASSWORD },
      { currentPassword: PASSWORD, newPassword: "NewSecurePassword456", userId: otherId },
    ];

    for (const body of invalidBodies) {
      const res = await putMyPassword({ cookie: empCookie, body });
      expect(res.status).toBe(400);
    }

    const malformed = await putMyPassword({ cookie: empCookie, rawBody: "{invalid" });
    expect(malformed.status).toBe(400);
  });

  it("未認証は 401 UNAUTHORIZED、Cookie 削除ヘッダーを返す", async () => {
    const res = await putMyPassword({
      body: { currentPassword: PASSWORD, newPassword: "NewSecurePassword456" },
    });
    expect(res.status).toBe(401);
    expect(tokenSetCookie(res)).toContain("Max-Age=0");
  });

  it("アカウントロック中（is_locked=TRUE）は 403 ACCOUNT_LOCKED、Cookie を削除する", async () => {
    await pool.query(`UPDATE employees SET is_locked = TRUE WHERE id = $1`, [empId]);
    const res = await putMyPassword({
      cookie: empCookie,
      body: { currentPassword: PASSWORD, newPassword: "NewSecurePassword456" },
    });
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ success: false, error: "ACCOUNT_LOCKED" });
    expect(tokenSetCookie(res)).toContain("Max-Age=0");
  });

  it("削除済みユーザーは 401 UNAUTHORIZED、Cookie を削除する", async () => {
    await pool.query(`DELETE FROM employees WHERE id = $1`, [empId]);
    const res = await putMyPassword({
      cookie: empCookie,
      body: { currentPassword: PASSWORD, newPassword: "NewSecurePassword456" },
    });
    expect(res.status).toBe(401);
    expect(tokenSetCookie(res)).toContain("Max-Age=0");
  });
});

describe("[4.4] PUT /admin/users/:id/password（管理者による全ユーザーのパスワード変更）", () => {
  it("ADMIN は一般社員のパスワードを現在のパスワードなしで変更でき、新パスワードでログインできる", async () => {
    const newPassword = "ResetByAdminPass123";
    const res = await putAdminPassword(empId, {
      cookie: adminCookie,
      body: { newPassword },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      message: "パスワードを変更しました。",
    });

    const oldLogin = await send(loginRoute, "/api/v1/auth/login", {
      method: "POST",
      body: { employeeId: "EMP001", password: PASSWORD },
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await send(loginRoute, "/api/v1/auth/login", {
      method: "POST",
      body: { employeeId: "EMP001", password: newPassword },
    });
    expect(newLogin.status).toBe(200);
  });

  it("ADMIN は他の管理者および自身のパスワードも変更できる", async () => {
    const otherAdminNew = "OtherAdminReset999";
    const resOther = await putAdminPassword(otherAdminId, {
      cookie: adminCookie,
      body: { newPassword: otherAdminNew },
    });
    expect(resOther.status).toBe(200);
    const otherLogin = await send(loginRoute, "/api/v1/auth/login", {
      method: "POST",
      body: { employeeId: "EMP998", password: otherAdminNew },
    });
    expect(otherLogin.status).toBe(200);

    const selfAdminNew = "SelfAdminReset999";
    const resSelf = await putAdminPassword(adminId, {
      cookie: adminCookie,
      body: { newPassword: selfAdminNew },
    });
    expect(resSelf.status).toBe(200);
    const selfLogin = await send(loginRoute, "/api/v1/auth/login", {
      method: "POST",
      body: { employeeId: "EMP999", password: selfAdminNew },
    });
    expect(selfLogin.status).toBe(200);
  });

  it("パスワード変更してもアカウントロック状態・失敗回数は維持される", async () => {
    await pool.query(`UPDATE employees SET is_locked = TRUE, failed_attempts = 5 WHERE id = $1`, [
      empId,
    ]);

    const res = await putAdminPassword(empId, {
      cookie: adminCookie,
      body: { newPassword: "LockedUserNewPass123" },
    });
    expect(res.status).toBe(200);

    const row = await pool.query<{ is_locked: boolean; failed_attempts: number }>(
      `SELECT is_locked, failed_attempts FROM employees WHERE id = $1`,
      [empId]
    );
    expect(row.rows[0]).toEqual({ is_locked: true, failed_attempts: 5 });
  });

  it("一般社員(EMPLOYEE)は自身・他人問わず管理者用パスワード変更APIを実行できない (403 FORBIDDEN)", async () => {
    const resOther = await putAdminPassword(otherId, {
      cookie: empCookie,
      body: { newPassword: "UnauthorizedPass123" },
    });
    expect(resOther.status).toBe(403);

    const resSelf = await putAdminPassword(empId, {
      cookie: empCookie,
      body: { newPassword: "UnauthorizedPass123" },
    });
    expect(resSelf.status).toBe(403);
  });

  it("未認証は 401 UNAUTHORIZED", async () => {
    const res = await putAdminPassword(empId, {
      body: { newPassword: "UnauthorizedPass123" },
    });
    expect(res.status).toBe(401);
  });

  it("UUIDv7形式不正（非UUID・UUIDv4）は 400、存在しない社員IDは 404 NOT_FOUND", async () => {
    const invalidIdRes = await putAdminPassword("not-a-uuid", {
      cookie: adminCookie,
      body: { newPassword: "ValidPassword123" },
    });
    expect(invalidIdRes.status).toBe(400);

    const uuidv4Res = await putAdminPassword("550e8400-e29b-41d4-a716-446655440000", {
      cookie: adminCookie,
      body: { newPassword: "ValidPassword123" },
    });
    expect(uuidv4Res.status).toBe(400);

    const notFoundRes = await putAdminPassword("01907d72-0000-7000-8000-000000000000", {
      cookie: adminCookie,
      body: { newPassword: "ValidPassword123" },
    });
    expect(notFoundRes.status).toBe(404);
  });

  it("バリデーションエラー（8文字未満・128文字超・空白のみ・許可外フィールド・JSON不正）は 400", async () => {
    const invalidBodies: unknown[] = [
      { newPassword: "short77" },
      { newPassword: "a".repeat(129) },
      { newPassword: "        " },
      {},
      { newPassword: "ValidPassword123", extra: true },
    ];
    for (const body of invalidBodies) {
      const res = await putAdminPassword(empId, { cookie: adminCookie, body });
      expect(res.status).toBe(400);
    }

    const malformed = await putAdminPassword(empId, {
      cookie: adminCookie,
      rawBody: "{invalid",
    });
    expect(malformed.status).toBe(400);
  });
});
