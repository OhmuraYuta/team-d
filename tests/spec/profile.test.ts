/**
 * 仕様: AI_SPECIFICATION.md 4.2「PATCH /employees/me/profile」
 *       docs/openapi.yaml /employees/me/profile
 */
import { beforeEach, describe, expect, it } from "vitest";
import { GET as detailRoute } from "@/app/api/v1/employees/[id]/route";
import { PATCH as updateProfileRoute } from "@/app/api/v1/employees/me/profile/route";
import { pool } from "@/lib/db";
import { insertEmployee, loginAs, send, tokenSetCookie } from "../helpers";

let empId: string;
let otherId: string;
let adminId: string;
let empCookie: string;
let adminCookie: string;

beforeEach(async () => {
  empId = await insertEmployee({
    loginId: "EMP001",
    lastName: "大村",
    firstName: "悠太",
    role: "EMPLOYEE",
    selfPR: "初期の自己PR",
    hobbyInfo: "初期の趣味",
  });
  otherId = await insertEmployee({
    loginId: "EMP002",
    lastName: "青木",
    firstName: "大隼",
    role: "EMPLOYEE",
    selfPR: "他人の自己PR",
    hobbyInfo: "他人の趣味",
  });
  adminId = await insertEmployee({
    loginId: "EMP999",
    lastName: "管理",
    firstName: "太郎",
    role: "ADMIN",
    selfPR: "管理者の自己PR",
    hobbyInfo: "管理者の趣味",
  });

  empCookie = await loginAs("EMP001");
  adminCookie = await loginAs("EMP999");
});

async function patchProfile(
  options: {
    cookie?: string;
    headers?: Record<string, string>;
    body?: unknown;
    rawBody?: string;
  } = {}
) {
  return send(updateProfileRoute, "/api/v1/employees/me/profile", {
    method: "PATCH",
    ...options,
  });
}

describe("[4.2] PATCH /employees/me/profile 正常系", () => {
  it("EMPLOYEE ロールで selfPR と hobbyInfo を同時更新でき、DB と updated_at が更新され他社員は変わらない", async () => {
    const before = await pool.query<{ updated_at: Date }>(
      `SELECT updated_at FROM employees WHERE id = $1`,
      [empId]
    );
    await pool.query(
      `UPDATE employees SET updated_at = updated_at - INTERVAL '1 hour' WHERE id = $1`,
      [empId]
    );
    const past = await pool.query<{ updated_at: Date }>(
      `SELECT updated_at FROM employees WHERE id = $1`,
      [empId]
    );
    expect(past.rows[0].updated_at.getTime()).toBeLessThan(before.rows[0].updated_at.getTime());

    const res = await patchProfile({
      cookie: empCookie,
      body: {
        selfPR: "フルスタックでのシステム開発が得意です。",
        hobbyInfo: "キャンプ、サイクリング",
      },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      selfPR: "フルスタックでのシステム開発が得意です。",
      hobbyInfo: "キャンプ、サイクリング",
      message: "プロフィールを更新しました。",
    });

    const after = await pool.query<{
      self_pr: string | null;
      hobby_info: string | null;
      updated_at: Date;
    }>(`SELECT self_pr, hobby_info, updated_at FROM employees WHERE id = $1`, [empId]);
    expect(after.rows[0].self_pr).toBe("フルスタックでのシステム開発が得意です。");
    expect(after.rows[0].hobby_info).toBe("キャンプ、サイクリング");
    expect(after.rows[0].updated_at.getTime()).toBeGreaterThan(
      past.rows[0].updated_at.getTime()
    );

    const other = await pool.query<{ self_pr: string | null; hobby_info: string | null }>(
      `SELECT self_pr, hobby_info FROM employees WHERE id = $1`,
      [otherId]
    );
    expect(other.rows[0]).toEqual({ self_pr: "他人の自己PR", hobby_info: "他人の趣味" });
  });

  it("ADMIN ロールでも自身のプロフィールを更新できる", async () => {
    const res = await patchProfile({
      cookie: adminCookie,
      body: { selfPR: "管理者の新しい自己PR", hobbyInfo: "読書" },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      selfPR: "管理者の新しい自己PR",
      hobbyInfo: "読書",
      message: "プロフィールを更新しました。",
    });

    const row = await pool.query<{ self_pr: string | null; hobby_info: string | null }>(
      `SELECT self_pr, hobby_info FROM employees WHERE id = $1`,
      [adminId]
    );
    expect(row.rows[0]).toEqual({ self_pr: "管理者の新しい自己PR", hobby_info: "読書" });
  });

  it("selfPR のみ指定した場合は hobbyInfo の現在値を維持する", async () => {
    const res = await patchProfile({
      cookie: empCookie,
      body: { selfPR: "更新後の自己PRのみ" },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      selfPR: "更新後の自己PRのみ",
      hobbyInfo: "初期の趣味",
      message: "プロフィールを更新しました。",
    });
  });

  it("hobbyInfo のみ指定した場合は selfPR の現在値を維持する", async () => {
    const res = await patchProfile({
      cookie: empCookie,
      body: { hobbyInfo: "更新後の趣味のみ" },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      selfPR: "初期の自己PR",
      hobbyInfo: "更新後の趣味のみ",
      message: "プロフィールを更新しました。",
    });
  });

  it("前後の空白は trim() されて保存される", async () => {
    const res = await patchProfile({
      cookie: empCookie,
      body: {
        selfPR: "  \t前後空白あり自己PR\n ",
        hobbyInfo: "  キャンプ  ",
      },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      selfPR: "前後空白あり自己PR",
      hobbyInfo: "キャンプ",
      message: "プロフィールを更新しました。",
    });
  });

  it("空文字・空白のみ・null を指定すると DB 上 NULL にクリアされ、レスポンスは空文字になる", async () => {
    const res1 = await patchProfile({
      cookie: empCookie,
      body: { selfPR: "", hobbyInfo: "   " },
    });
    expect(res1.status).toBe(200);
    expect(await res1.json()).toEqual({
      success: true,
      selfPR: "",
      hobbyInfo: "",
      message: "プロフィールを更新しました。",
    });

    const db1 = await pool.query<{ self_pr: string | null; hobby_info: string | null }>(
      `SELECT self_pr, hobby_info FROM employees WHERE id = $1`,
      [empId]
    );
    expect(db1.rows[0]).toEqual({ self_pr: null, hobby_info: null });

    await patchProfile({
      cookie: empCookie,
      body: { selfPR: "再設定", hobbyInfo: "再設定趣味" },
    });

    const res2 = await patchProfile({
      cookie: empCookie,
      body: { selfPR: null, hobbyInfo: null },
    });
    expect(res2.status).toBe(200);
    expect(await res2.json()).toEqual({
      success: true,
      selfPR: "",
      hobbyInfo: "",
      message: "プロフィールを更新しました。",
    });

    const db2 = await pool.query<{ self_pr: string | null; hobby_info: string | null }>(
      `SELECT self_pr, hobby_info FROM employees WHERE id = $1`,
      [empId]
    );
    expect(db2.rows[0]).toEqual({ self_pr: null, hobby_info: null });
  });

  it("境界値: selfPR ちょうど 1000 文字、hobbyInfo ちょうど 500 文字で 200", async () => {
    const selfPR1000 = `  ${"あ".repeat(1000)}  `;
    const hobby500 = `  ${"い".repeat(500)}  `;

    const res = await patchProfile({
      cookie: empCookie,
      body: { selfPR: selfPR1000, hobbyInfo: hobby500 },
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.selfPR).toHaveLength(1000);
    expect(json.hobbyInfo).toHaveLength(500);
  });

  it("Authorization: Bearer <JWT> でも更新でき、GET /employees/:id に反映される", async () => {
    const token = empCookie.slice("token=".length);
    const res = await patchProfile({
      headers: { authorization: `Bearer ${token}` },
      body: { selfPR: "Bearer更新自己PR", hobbyInfo: "Bearer更新趣味" },
    });
    expect(res.status).toBe(200);

    const detailRes = await send(detailRoute, `/api/v1/employees/${empId}`, {
      cookie: empCookie,
      params: { id: empId },
    });
    expect(detailRes.status).toBe(200);
    const detail = await detailRes.json();
    expect(detail.selfPR).toBe("Bearer更新自己PR");
    expect(detail.hobbyInfo).toBe("Bearer更新趣味");
  });
});

describe("[4.2] PATCH /employees/me/profile バリデーション (400)", () => {
  it("不正な JSON は 400 BAD_REQUEST", async () => {
    const res = await patchProfile({ cookie: empCookie, rawBody: "{invalid" });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ success: false, error: "BAD_REQUEST" });
  });

  it.each([
    ["配列ボディ", []],
    ["null ボディ", null],
  ])("%s は 400 BAD_REQUEST", async (_label, body) => {
    const res = await patchProfile({ cookie: empCookie, body });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ success: false, error: "BAD_REQUEST" });
  });

  it("空オブジェクト {}（更新項目未指定）は 400 BAD_REQUEST", async () => {
    const res = await patchProfile({ cookie: empCookie, body: {} });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      success: false,
      error: "BAD_REQUEST",
      message: "更新する項目を1つ以上指定してください。",
    });
  });

  it.each([
    { selfPR: "ok", lastName: "変更" },
    { role: "ADMIN" },
    { hobbyInfo: "釣り", unknown: 1 },
  ])("未知フィールドを含む %j は 400 BAD_REQUEST", async (body) => {
    const res = await patchProfile({ cookie: empCookie, body });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ success: false, error: "BAD_REQUEST" });
  });

  it.each([
    { selfPR: 123 },
    { hobbyInfo: ["キャンプ"] },
    { selfPR: true },
    { hobbyInfo: { text: "読書" } },
  ])("型不正 %j は 400 BAD_REQUEST", async (body) => {
    const res = await patchProfile({ cookie: empCookie, body });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ success: false, error: "BAD_REQUEST" });
  });

  it("selfPR が 1001 文字を超えると 400 BAD_REQUEST", async () => {
    const res = await patchProfile({
      cookie: empCookie,
      body: { selfPR: "あ".repeat(1001) },
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ success: false, error: "BAD_REQUEST" });
  });

  it("hobbyInfo が 501 文字を超えると 400 BAD_REQUEST", async () => {
    const res = await patchProfile({
      cookie: empCookie,
      body: { hobbyInfo: "い".repeat(501) },
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ success: false, error: "BAD_REQUEST" });
  });
});

describe("[4.2] PATCH /employees/me/profile 認証・アカウントロック (401 / 403)", () => {
  it("未認証（Cookie なし）は 401 UNAUTHORIZED かつ token Cookie 削除ヘッダーを返す", async () => {
    const res = await patchProfile({ body: { selfPR: "更新" } });
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ success: false, error: "UNAUTHORIZED" });
    expect(tokenSetCookie(res)).toMatch(/^token=;|Max-Age=0/i);
  });

  it("不正トークンは 401 UNAUTHORIZED かつ token Cookie 削除ヘッダーを返す", async () => {
    const res = await patchProfile({
      cookie: "token=invalid.jwt.token",
      body: { selfPR: "更新" },
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ success: false, error: "UNAUTHORIZED" });
    expect(tokenSetCookie(res)).toMatch(/^token=;|Max-Age=0/i);
  });

  it("トークン発行後に DB から削除された社員は 401 UNAUTHORIZED かつ Cookie 削除", async () => {
    await pool.query(`DELETE FROM employees WHERE id = $1`, [empId]);
    const res = await patchProfile({
      cookie: empCookie,
      body: { selfPR: "更新" },
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ success: false, error: "UNAUTHORIZED" });
    expect(tokenSetCookie(res)).toMatch(/^token=;|Max-Age=0/i);
  });

  it("トークン発行後にロックされた社員は 403 ACCOUNT_LOCKED かつ Cookie 削除", async () => {
    await pool.query(`UPDATE employees SET is_locked = TRUE WHERE id = $1`, [empId]);
    const res = await patchProfile({
      cookie: empCookie,
      body: { selfPR: "更新" },
    });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      success: false,
      error: "ACCOUNT_LOCKED",
      message: "アカウントがロックされています。管理者に問い合わせてください。",
    });
    expect(tokenSetCookie(res)).toMatch(/^token=;|Max-Age=0/i);
  });
});
