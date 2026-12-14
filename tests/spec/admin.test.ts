/**
 * 仕様: AI_SPECIFICATION.md 2「ロールと権限」, 4.4「管理者機能」, 6.1「権限不足は403」
 *       docs/openapi.yaml /admin/*
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uuidv7 } from "uuidv7";
import { updateMaxFailedAttempts } from "@/lib/api/admin";
import { POST as createRoute } from "@/app/api/v1/admin/employees/route";
import {
  DELETE as deleteRoute,
  GET as adminDetailRoute,
  PUT as updateRoute,
} from "@/app/api/v1/admin/employees/[id]/route";
import {
  GET as getSettingsRoute,
  PUT as settingsRoute,
} from "@/app/api/v1/admin/settings/max-failed-attempts/route";
import { POST as unlockRoute } from "@/app/api/v1/admin/users/[id]/unlock/route";
import { GET as searchRoute } from "@/app/api/v1/employees/route";
import { GET as detailRoute } from "@/app/api/v1/employees/[id]/route";
import { pool } from "@/lib/db";
import {
  accountState,
  insertEmployee,
  insertMaster,
  login,
  loginAs,
  PASSWORD,
  send,
  UUID_V7,
} from "../helpers";

let adminCookie: string;
let employeeCookie: string;
let employeeId: string;

const UUID_V4 = "550e8400-e29b-41d4-a716-446655440000";

afterEach(() => {
  vi.unstubAllGlobals();
});

beforeEach(async () => {
  await insertEmployee({ loginId: "ADM001", role: "ADMIN" });
  employeeId = await insertEmployee({ loginId: "EMP001", role: "EMPLOYEE" });
  adminCookie = await loginAs("ADM001");
  employeeCookie = await loginAs("EMP001");
});

const newEmployee = {
  loginId: "EMP100",
  password: "InitialPass1",
  lastName: "佐藤",
  firstName: "花子",
  email: "sato@example.com",
};

const create = (body: unknown, cookie = adminCookie) =>
  send(createRoute, "/api/v1/admin/employees", { method: "POST", cookie, body });
const adminDetail = (id: string, cookie = adminCookie) =>
  send(adminDetailRoute, `/api/v1/admin/employees/${id}`, {
    method: "GET",
    cookie,
    params: { id },
  });
const update = (id: string, body: unknown, cookie = adminCookie) =>
  send(updateRoute, `/api/v1/admin/employees/${id}`, {
    method: "PUT",
    cookie,
    body,
    params: { id },
  });
const remove = (id: string, cookie = adminCookie) =>
  send(deleteRoute, `/api/v1/admin/employees/${id}`, { method: "DELETE", cookie, params: { id } });
const unlock = (id: string, cookie = adminCookie) =>
  send(unlockRoute, `/api/v1/admin/users/${id}/unlock`, { method: "POST", cookie, params: { id } });
const getMax = (cookie = adminCookie) =>
  send(getSettingsRoute, "/api/v1/admin/settings/max-failed-attempts", {
    method: "GET",
    cookie,
  });
const setMax = (body: unknown, cookie = adminCookie) =>
  send(settingsRoute, "/api/v1/admin/settings/max-failed-attempts", {
    method: "PUT",
    cookie,
    body,
  });
const detail = (id: string, cookie = adminCookie) =>
  send(detailRoute, `/api/v1/employees/${id}`, { cookie, params: { id } });

const employeeCount = async () =>
  (await pool.query("SELECT count(*)::int AS n FROM employees")).rows[0].n as number;

// ---------------------------------------------------------------------------
describe("[2][6.1] 管理者機能の権限", () => {
  const operations = {
    "GET /admin/employees/:id": (c: string) => adminDetail(employeeId, c),
    "POST /admin/employees": (c: string) => create(newEmployee, c),
    "PUT /admin/employees/:id": (c: string) => update(employeeId, { lastName: "改ざん" }, c),
    "DELETE /admin/employees/:id": (c: string) => remove(employeeId, c),
    "POST /admin/users/:id/unlock": (c: string) => unlock(employeeId, c),
    "GET /admin/settings/max-failed-attempts": (c: string) => getMax(c),
    "PUT /admin/settings/max-failed-attempts": (c: string) => setMax({ maxFailedAttempts: 1 }, c),
  };

  for (const [name, call] of Object.entries(operations)) {
    it(`${name}: 未ログインは 401`, async () => {
      expect((await call("")).status).toBe(401);
    });

    it(`${name}: 一般社員は 403 で、データは一切変わらない`, async () => {
      const before = (await pool.query("SELECT * FROM employees ORDER BY id")).rows;
      const settingsBefore = (await pool.query("SELECT * FROM system_settings")).rows;

      expect((await call(employeeCookie)).status).toBe(403);

      expect((await pool.query("SELECT * FROM employees ORDER BY id")).rows).toEqual(before);
      expect((await pool.query("SELECT * FROM system_settings")).rows).toEqual(settingsBefore);
    });
  }

  it("管理者は一般社員の権限（社員検索）も持つ", async () => {
    expect((await send(searchRoute, "/api/v1/employees", { cookie: adminCookie })).status).toBe(
      200
    );
  });
});

// ---------------------------------------------------------------------------
describe("[4.4] POST /admin/employees（新規登録）", () => {
  it("201 と { success: true, id: UUIDv7, message } を返す（[3] IDはアプリ側でUUIDv7を生成）", async () => {
    const res = await create(newEmployee);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({
      success: true,
      id: expect.stringMatching(UUID_V7),
      message: expect.any(String),
    });
  });

  it("登録した社員は社員詳細APIで取得でき、所属・スキル・業務経験・過去プロジェクトも保存されている", async () => {
    const dept = await insertMaster("departments", "人事部");
    const skill = await insertMaster("skills", "Python");
    const exp = await insertMaster("experiences", "プロジェクトマネジメント");
    const proj = await insertMaster("projects", "採用システム");
    const res = await create({
      ...newEmployee,
      departmentId: dept,
      skills: [skill],
      selfPR: "よろしくお願いします",
      experiences: [exp],
      projects: [{ projectId: proj, startDate: "2024-04-01" }],
    });
    const { id } = await res.json();

    const body = await (await detail(id)).json();
    expect(body).toMatchObject({
      employeeId: "EMP100",
      lastName: "佐藤",
      firstName: "花子",
      email: "sato@example.com",
      department: "人事部",
      skills: ["Python"],
      selfPR: "よろしくお願いします",
      experiences: ["プロジェクトマネジメント"],
      projects: [{ name: "採用システム", startDate: "2024-04-01", endDate: null }],
    });
  });

  it("登録した社員は、設定したパスワードでログインできる", async () => {
    await create(newEmployee);
    expect((await login("EMP100", "InitialPass1")).status).toBe(200);
  });

  it("パスワードは平文で保存しない", async () => {
    await create(newEmployee);
    const { rows } = await pool.query(
      "SELECT password_hash FROM employees WHERE login_id = 'EMP100'"
    );
    expect(rows[0].password_hash).not.toContain("InitialPass1");
  });

  it("role を省略したら EMPLOYEE（DBのデフォルトと同じ）", async () => {
    await create(newEmployee);
    const { user } = await (await login("EMP100", "InitialPass1")).json();
    expect(user.role).toBe("EMPLOYEE");
  });

  it("[openapi] 社員IDが重複していたら 409 で、登録されない", async () => {
    const before = await employeeCount();
    const res = await create({ ...newEmployee, loginId: "EMP001" });
    expect(res.status).toBe(409);
    expect(await employeeCount()).toBe(before);
  });

  it("[openapi] メールアドレスが重複していたら 409", async () => {
    expect((await create({ ...newEmployee, email: "emp001@example.com" })).status).toBe(409);
  });

  it.each([
    ["loginId なし", { ...newEmployee, loginId: undefined }],
    ["password なし", { ...newEmployee, password: undefined }],
    ["password が7文字", { ...newEmployee, password: "short77" }],
    ["password が129文字", { ...newEmployee, password: "a".repeat(129) }],
    ["password が空白のみ", { ...newEmployee, password: "        " }],
    ["selfPR が1001文字", { ...newEmployee, selfPR: "あ".repeat(1001) }],
    ["hobbyInfo が501文字", { ...newEmployee, hobbyInfo: "い".repeat(501) }],
    ["lastName なし", { ...newEmployee, lastName: undefined }],
    ["firstName なし", { ...newEmployee, firstName: undefined }],
    ["email なし", { ...newEmployee, email: undefined }],
    ["email の形式が不正", { ...newEmployee, email: "not-an-email" }],
    ["role が EMPLOYEE/ADMIN 以外", { ...newEmployee, role: "SUPERUSER" }],
    ["departmentId が非UUID", { ...newEmployee, departmentId: "not-a-uuid" }],
    ["locationId が非UUID", { ...newEmployee, locationId: "not-a-uuid" }],
    ["positionId が非UUID", { ...newEmployee, positionId: "not-a-uuid" }],
    ["seatId が非UUID", { ...newEmployee, seatId: "not-a-uuid" }],
    ["departmentId がUUIDv4", { ...newEmployee, departmentId: UUID_V4 }],
    ["locationId がUUIDv4", { ...newEmployee, locationId: UUID_V4 }],
    ["positionId がUUIDv4", { ...newEmployee, positionId: UUID_V4 }],
    ["seatId がUUIDv4", { ...newEmployee, seatId: UUID_V4 }],
  ])("[openapi] バリデーションエラー（%s）は 400 で、登録されない", async (_label, body) => {
    const before = await employeeCount();
    expect((await create(body)).status).toBe(400);
    expect(await employeeCount()).toBe(before);
  });

  it("[4.4] 業務経験・過去プロジェクトの中間テーブルにも正しく関連付けられる", async () => {
    const expA = await insertMaster("experiences", "要件定義");
    const expB = await insertMaster("experiences", "システム設計");
    const projA = await insertMaster("projects", "A");
    const projB = await insertMaster("projects", "B");
    const res = await create({
      ...newEmployee,
      experiences: [expA, expB],
      projects: [
        { projectId: projA, startDate: "2024-04-01", endDate: "2025-03-31" },
        { projectId: projB, startDate: "2025-04-01" },
      ],
    });
    const { id } = await res.json();
    const { rows: expRows } = await pool.query(
      "SELECT experience_id::text FROM employee_experiences WHERE employee_id = $1",
      [id]
    );
    expect(expRows).toHaveLength(2);
    for (const row of expRows) expect(row.experience_id).toMatch(UUID_V7);

    const { rows: projRows } = await pool.query(
      "SELECT project_id::text FROM employee_projects WHERE employee_id = $1",
      [id]
    );
    expect(projRows).toHaveLength(2);
    for (const row of projRows) expect(row.project_id).toMatch(UUID_V7);
  });
});

// ---------------------------------------------------------------------------
describe("[4.4] PUT /admin/employees/:id（更新）", () => {
  it("200 を返し、変更内容が社員詳細に反映される", async () => {
    const res = await update(employeeId, { lastName: "鈴木", hobbyInfo: "将棋" });
    expect(res.status).toBe(200);
    expect(await (await detail(employeeId)).json()).toMatchObject({
      lastName: "鈴木",
      hobbyInfo: "将棋",
    });
  });

  it("指定しなかった項目は変わらない", async () => {
    await update(employeeId, { lastName: "鈴木" });
    expect(await (await detail(employeeId)).json()).toMatchObject({
      employeeId: "EMP001",
      firstName: "太郎",
      email: "emp001@example.com",
    });
  });

  it("role を ADMIN に変えると、次のログインから管理者になる", async () => {
    await update(employeeId, { role: "ADMIN" });
    const { user } = await (await login("EMP001", PASSWORD)).json();
    expect(user.role).toBe("ADMIN");
  });

  it("[4.4] 業務経験・過去プロジェクトを更新できる", async () => {
    const exp = await insertMaster("experiences", "チームリード");
    const proj = await insertMaster("projects", "新プロジェクト");
    await update(employeeId, {
      experiences: [exp],
      projects: [{ projectId: proj, startDate: "2025-04-01", endDate: null }],
    });
    const { rows: expRows } = await pool.query(
      "SELECT experience_id::text FROM employee_experiences WHERE employee_id = $1",
      [employeeId]
    );
    expect(expRows).toHaveLength(1);
    expect(expRows[0].experience_id).toBe(exp);

    const { rows: projRows } = await pool.query(
      "SELECT project_id::text FROM employee_projects WHERE employee_id = $1",
      [employeeId]
    );
    expect(projRows).toHaveLength(1);
    expect(projRows[0].project_id).toBe(proj);
  });

  it("パスIDおよびマスタIDに UUIDv4 を指定したら 400 を返す", async () => {
    expect((await update(UUID_V4, { lastName: "変更" })).status).toBe(400);
    for (const field of ["departmentId", "locationId", "positionId", "seatId"] as const) {
      expect((await update(employeeId, { [field]: UUID_V4 })).status).toBe(400);
    }
  });

  it("selfPR が1000文字超・hobbyInfo が500文字超の場合は 400 を返す", async () => {
    expect((await update(employeeId, { selfPR: "あ".repeat(1001) })).status).toBe(400);
    expect((await update(employeeId, { hobbyInfo: "い".repeat(501) })).status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
describe("[4.4] GET /admin/employees/:id（編集用詳細取得）", () => {
  it("200 でロール・各マスタID・過去プロジェクト参画履歴を返す", async () => {
    const dept = await insertMaster("departments", "技術開発部");
    const loc = await insertMaster("locations", "技術センター");
    const pos = await insertMaster("positions", "主任");
    const skill = await insertMaster("skills", "TypeScript");
    const cred = await insertMaster("credentials", "応用情報技術者");
    const exp = await insertMaster("experiences", "システム設計");
    const proj = await insertMaster("projects", "基幹刷新");

    await update(employeeId, {
      lastName: "編集",
      firstName: "対象",
      role: "ADMIN",
      departmentId: dept,
      locationId: loc,
      positionId: pos,
      selfPR: "PR本文",
      hobbyInfo: "読書",
      skills: [skill],
      credentials: [cred],
      experiences: [exp],
      projects: [{ projectId: proj, startDate: "2025-04-01", endDate: "2026-03-31" }],
    });

    const res = await adminDetail(employeeId);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      id: employeeId,
      loginId: "EMP001",
      lastName: "編集",
      firstName: "対象",
      email: "emp001@example.com",
      role: "ADMIN",
      departmentId: dept,
      locationId: loc,
      positionId: pos,
      seatId: null,
      photoUrl: null,
      selfPR: "PR本文",
      hobbyInfo: "読書",
      skills: [skill],
      credentials: [cred],
      experiences: [exp],
      projects: [{ projectId: proj, startDate: "2025-04-01", endDate: "2026-03-31" }],
    });
  });

  it("存在しないUUIDは404、不正なIDやUUIDv4は400を返す", async () => {
    expect((await adminDetail(uuidv7())).status).toBe(404);
    expect((await adminDetail("invalid-id")).status).toBe(400);
    expect((await adminDetail(UUID_V4)).status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
describe("[4.4] DELETE /admin/employees/:id（削除）", () => {
  it("204 を返し、その社員は社員詳細で 404・検索にも出なくなる", async () => {
    expect((await remove(employeeId)).status).toBe(204);
    expect((await detail(employeeId)).status).toBe(404);
    const search = await (
      await send(searchRoute, "/api/v1/employees?employeeId=EMP001", { cookie: adminCookie })
    ).json();
    expect(search.totalCount).toBe(0);
  });

  it("削除された社員はログインできない", async () => {
    await remove(employeeId);
    expect((await login("EMP001", PASSWORD)).status).not.toBe(200);
  });

  it("ありがとうメッセージを送受信していた社員も削除できる", async () => {
    const adminId = (await pool.query("SELECT id FROM employees WHERE login_id='ADM001'")).rows[0]
      .id;
    await pool.query(
      "INSERT INTO thank_you_messages (id, sender_id, receiver_id, content) VALUES ($1, $2, $3, 'ありがとう')",
      [uuidv7(), adminId, employeeId]
    );
    expect((await remove(employeeId)).status).toBe(204);
  });

  it("ログイン中の管理者自身は削除できず 400 を返す", async () => {
    const adminId = (await pool.query("SELECT id FROM employees WHERE login_id='ADM001'")).rows[0]
      .id as string;
    const before = await employeeCount();
    expect((await remove(adminId)).status).toBe(400);
    expect(await employeeCount()).toBe(before);
  });

  it("存在しないUUIDは 404、不正なIDやUUIDv4は 400 を返す", async () => {
    expect((await remove(uuidv7())).status).toBe(404);
    expect((await remove("invalid-id")).status).toBe(400);
    expect((await remove(UUID_V4)).status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
describe("[4.4] POST /admin/users/:id/unlock（ロック解除）", () => {
  it("ロックを解除して失敗回数を0にし、その社員は再びログインできる", async () => {
    for (let i = 0; i < 5; i++) await login("EMP001", "wrong-password");
    expect((await accountState("EMP001"))!.is_locked).toBe(true);

    expect((await unlock(employeeId)).status).toBe(200);
    expect(await accountState("EMP001")).toMatchObject({ is_locked: false, failed_attempts: 0 });
    expect((await login("EMP001", PASSWORD)).status).toBe(200);
  });

  it("解除後は、また5回連続で失敗するまでロックされない（回数がリセットされている）", async () => {
    for (let i = 0; i < 5; i++) await login("EMP001", "wrong-password");
    await unlock(employeeId);
    for (let i = 0; i < 4; i++) await login("EMP001", "wrong-password");
    expect((await accountState("EMP001"))!.is_locked).toBe(false);
  });

  it("GET /employees/:id は管理者にはロック状態（isLocked/failedAttempts/lockedAt）を返し、一般社員には返さない", async () => {
    for (let i = 0; i < 5; i++) await login("EMP001", "wrong-password");

    const adminLockedBody = await (await detail(employeeId, adminCookie)).json();
    expect(adminLockedBody).toMatchObject({
      isLocked: true,
      failedAttempts: 5,
    });
    expect(typeof adminLockedBody.lockedAt).toBe("string");

    const otherEmployeeId = await insertEmployee({ loginId: "EMP002", role: "EMPLOYEE" });
    const otherCookie = await loginAs("EMP002");
    const employeeViewBody = await (await detail(employeeId, otherCookie)).json();
    expect(employeeViewBody).not.toHaveProperty("isLocked");
    expect(employeeViewBody).not.toHaveProperty("failedAttempts");
    expect(employeeViewBody).not.toHaveProperty("lockedAt");
    expect(otherEmployeeId).toBeTruthy();

    await unlock(employeeId);
    const adminUnlockedBody = await (await detail(employeeId, adminCookie)).json();
    expect(adminUnlockedBody).toMatchObject({
      isLocked: false,
      failedAttempts: 0,
      lockedAt: null,
    });
  });

  it("GET /employees/:id はトークン発行後に ADMIN から EMPLOYEE へ降格された場合、ロック状態を返さない", async () => {
    await pool.query(
      `UPDATE employees SET is_locked = TRUE, failed_attempts = 5, locked_at = TIMESTAMP '2026-06-29 09:00:00' WHERE id = $1`,
      [employeeId]
    );
    await pool.query(`UPDATE employees SET role = 'EMPLOYEE' WHERE login_id = 'ADM001'`);

    const body = await (await detail(employeeId, adminCookie)).json();
    expect(body).not.toHaveProperty("isLocked");
    expect(body).not.toHaveProperty("failedAttempts");
    expect(body).not.toHaveProperty("lockedAt");
  });

  it("GET /employees/:id の lockedAt は DB 上の UTC 時刻とずれない ISO 8601 文字列で返却される", async () => {
    await pool.query(
      `UPDATE employees SET is_locked = TRUE, failed_attempts = 5, locked_at = TIMESTAMP '2026-06-29 09:00:00' WHERE id = $1`,
      [employeeId]
    );

    const body = await (await detail(employeeId, adminCookie)).json();
    expect(body.lockedAt).toBe("2026-06-29T09:00:00.000Z");
  });

  it("不正なIDやUUIDv4は 400 を返す", async () => {
    expect((await unlock("invalid-id")).status).toBe(400);
    expect((await unlock(UUID_V4)).status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
describe("[4.4] GET /admin/settings/max-failed-attempts（ログイン失敗許容回数取得）", () => {
  it("初期値 5 を返し、PUT で変更した値も取得できる", async () => {
    const initialRes = await getMax();
    expect(initialRes.status).toBe(200);
    expect(await initialRes.json()).toEqual({ maxFailedAttempts: 5 });

    await setMax({ maxFailedAttempts: 8 });
    const updatedRes = await getMax();
    expect(updatedRes.status).toBe(200);
    expect(await updatedRes.json()).toEqual({ maxFailedAttempts: 8 });
  });

  it("system_settings に行が存在しない場合はデフォルト値 5 を返す", async () => {
    await pool.query("DELETE FROM system_settings WHERE key = 'max_failed_attempts'");
    const res = await getMax();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ maxFailedAttempts: 5 });
  });
});

// ---------------------------------------------------------------------------
describe("[4.4] PUT /admin/settings/max-failed-attempts（ログイン失敗許容回数）", () => {
  it("[openapi] 200 と { success: true, maxFailedAttempts, message } を返す", async () => {
    const res = await setMax({ maxFailedAttempts: 3 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      maxFailedAttempts: 3,
      message: "ログイン失敗許容回数を変更しました。",
    });
  });

  it("3回に変更すると、3回連続失敗でロックされる", async () => {
    await setMax({ maxFailedAttempts: 3 });
    for (let i = 0; i < 2; i++) await login("EMP001", "wrong-password");
    expect((await accountState("EMP001"))!.is_locked).toBe(false);
    expect((await login("EMP001", "wrong-password")).status).toBe(403);
    expect((await accountState("EMP001"))!.is_locked).toBe(true);
  });

  it("10回に変更すると、5回失敗してもロックされない", async () => {
    await setMax({ maxFailedAttempts: 10 });
    for (let i = 0; i < 5; i++) await login("EMP001", "wrong-password");
    expect((await accountState("EMP001"))!.is_locked).toBe(false);
  });

  it.each([[0], [-1], [2.5], ["5"], [null], [undefined]])(
    "[openapi] integer・minimum 1 を満たさない値 (%j) は 400 で、設定は変わらない",
    async (value) => {
      expect((await setMax({ maxFailedAttempts: value })).status).toBe(400);
      const { rows } = await pool.query(
        "SELECT value FROM system_settings WHERE key='max_failed_attempts'"
      );
      expect(rows[0].value).toBe("5");
    }
  );

  it("フロントAPIクライアント updateMaxFailedAttempts が { maxFailedAttempts } を送信する", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          maxFailedAttempts: 3,
          message: "ログイン失敗許容回数を変更しました。",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await updateMaxFailedAttempts(3);
    expect(result).toEqual({
      success: true,
      maxFailedAttempts: 3,
      message: "ログイン失敗許容回数を変更しました。",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/admin/settings/max-failed-attempts");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual({ maxFailedAttempts: 3 });
  });
});
