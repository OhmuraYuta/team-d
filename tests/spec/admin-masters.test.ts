/**
 * 仕様: AI_SPECIFICATION.md 2「ロールと権限」, 4.4「管理者機能（マスタ管理）」, 4.5「マスタ系」, 6.1「認可」
 *       docs/openapi.yaml /admin/masters/*
 */
import { beforeEach, describe, expect, it } from "vitest";
import { uuidv7 } from "uuidv7";
import { POST as createMasterRoute } from "@/app/api/v1/admin/masters/[type]/route";
import {
  DELETE as deleteMasterRoute,
  PUT as updateMasterRoute,
} from "@/app/api/v1/admin/masters/[type]/[id]/route";
import { GET as getDepartmentsRoute } from "@/app/api/v1/departments/route";
import { GET as getLocationsRoute } from "@/app/api/v1/locations/route";
import { GET as getPositionsRoute } from "@/app/api/v1/positions/route";
import { GET as getSkillsRoute } from "@/app/api/v1/skills/route";
import { GET as getCredentialsRoute } from "@/app/api/v1/credentials/route";
import { GET as getExperiencesRoute } from "@/app/api/v1/experiences/route";
import { GET as getProjectsRoute } from "@/app/api/v1/projects/route";
import { pool } from "@/lib/db";
import type { MasterType } from "@/lib/masters";
import {
  insertEmployee,
  insertMaster,
  insertSeat,
  isPassThrough,
  loginAs,
  makeRequest,
  runMiddleware,
  send,
  UUID_V7,
} from "../helpers";

let adminCookie: string;
let employeeCookie: string;

beforeEach(async () => {
  await insertEmployee({ loginId: "ADM001", role: "ADMIN" });
  await insertEmployee({ loginId: "EMP001", role: "EMPLOYEE" });
  adminCookie = await loginAs("ADM001");
  employeeCookie = await loginAs("EMP001");
});

const createMaster = (type: string, body: unknown, cookie = adminCookie) =>
  send(createMasterRoute, `/api/v1/admin/masters/${type}`, {
    method: "POST",
    cookie,
    body,
    params: { type },
  });

const updateMaster = (type: string, id: string, body: unknown, cookie = adminCookie) =>
  send(updateMasterRoute, `/api/v1/admin/masters/${type}/${id}`, {
    method: "PUT",
    cookie,
    body,
    params: { type, id },
  });

const deleteMaster = (type: string, id: string, cookie = adminCookie) =>
  send(deleteMasterRoute, `/api/v1/admin/masters/${type}/${id}`, {
    method: "DELETE",
    cookie,
    params: { type, id },
  });

const listRoutes: Record<MasterType, typeof getLocationsRoute> = {
  departments: getDepartmentsRoute,
  locations: getLocationsRoute,
  positions: getPositionsRoute,
  skills: getSkillsRoute,
  credentials: getCredentialsRoute,
  experiences: getExperiencesRoute,
  projects: getProjectsRoute,
};

// ---------------------------------------------------------------------------
describe("[2][6.1] マスタ管理機能の認可", () => {
  it("POST/PUT/DELETE: 未ログインは 401、一般社員は 403 で DB は変化しない", async () => {
    const locId = await insertMaster("locations", "本社");

    const ops = [
      (c: string) => createMaster("locations", { name: "大阪支社" }, c),
      (c: string) => updateMaster("locations", locId, { name: "東京本社" }, c),
      (c: string) => deleteMaster("locations", locId, c),
    ];

    for (const call of ops) {
      expect((await call("")).status).toBe(401);

      const before = (await pool.query("SELECT id, name FROM locations ORDER BY id")).rows;
      expect((await call(employeeCookie)).status).toBe(403);
      expect((await pool.query("SELECT id, name FROM locations ORDER BY id")).rows).toEqual(before);
    }
  });

  it("/admin 画面へのアクセスは一般社員をトップ(/)へリダイレクトし、管理者は通過させる", async () => {
    const empRes = await runMiddleware(makeRequest("/admin", { cookie: employeeCookie }));
    expect(empRes.status).toBe(307);
    expect(new URL(empRes.headers.get("location")!).pathname).toBe("/");

    const empSubRes = await runMiddleware(
      makeRequest("/admin/masters", { cookie: employeeCookie })
    );
    expect(empSubRes.status).toBe(307);
    expect(new URL(empSubRes.headers.get("location")!).pathname).toBe("/");

    const adminRes = await runMiddleware(makeRequest("/admin", { cookie: adminCookie }));
    expect(isPassThrough(adminRes)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
describe("[4.4] POST /admin/masters/:type（マスタ新規登録）", () => {
  it.each<[MasterType, string]>([
    ["departments", "品質保証部"],
    ["locations", "大阪支社"],
    ["positions", "シニアマネージャー"],
    ["skills", "Rust"],
    ["credentials", "データベーススペシャリスト"],
    ["experiences", "クラウド基盤設計"],
    ["projects", "次世代生産管理システム"],
  ])("%s を新規登録でき、UUIDv7が発行され一覧APIにも反映される", async (type, sampleName) => {
    const res = await createMaster(type, { name: `  ${sampleName}  ` });
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body).toEqual({
      success: true,
      item: {
        id: expect.stringMatching(UUID_V7),
        name: sampleName,
      },
      message: expect.any(String),
    });

    const listRes = await send(listRoutes[type], `/api/v1/${type}`, { cookie: adminCookie });
    expect(listRes.status).toBe(200);
    const items = (await listRes.json()) as { id: string; name: string }[];
    expect(items).toContainEqual({ id: body.item.id, name: sampleName });
  });

  it("同名マスタの重複登録は 409 Conflict を返し、件数は増えない", async () => {
    await insertMaster("skills", "TypeScript");

    const res = await createMaster("skills", { name: "TypeScript" });
    expect(res.status).toBe(409);

    const { rows } = await pool.query("SELECT id FROM skills WHERE name = 'TypeScript'");
    expect(rows).toHaveLength(1);
  });

  it.each([
    ["空文字", { name: "" }],
    ["空白のみ", { name: "   " }],
    ["256文字", { name: "あ".repeat(256) }],
    ["数値型", { name: 123 }],
    ["name 欠落", {}],
    ["配列ボディ", ["大阪支社"]],
  ])("バリデーションエラー（%s）は 400 を返す", async (_label, body) => {
    expect((await createMaster("locations", body)).status).toBe(400);
  });

  it("不正なJSONは 400、未定義マスタ種別は 404 を返す", async () => {
    const badJson = await send(createMasterRoute, "/api/v1/admin/masters/locations", {
      method: "POST",
      cookie: adminCookie,
      rawBody: "{invalid",
      params: { type: "locations" },
    });
    expect(badJson.status).toBe(400);

    expect((await createMaster("unknown", { name: "テスト" })).status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
describe("[4.4] PUT /admin/masters/:type/:id（マスタ名称更新）", () => {
  it("名称を更新でき、DBに反映される", async () => {
    const id = await insertMaster("locations", "大阪支社");
    const res = await updateMaster("locations", id, { name: "  関西支社  " });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      item: { id, name: "関西支社" },
      message: expect.any(String),
    });

    const { rows } = await pool.query("SELECT name FROM locations WHERE id = $1", [id]);
    expect(rows[0].name).toBe("関西支社");
  });

  it("他項目と重複する名称への変更は 409、同じ名称のままの更新は 200 を返す", async () => {
    const idA = await insertMaster("skills", "Go");
    await insertMaster("skills", "Python");

    expect((await updateMaster("skills", idA, { name: "Python" })).status).toBe(409);
    expect((await updateMaster("skills", idA, { name: "Go" })).status).toBe(200);
  });

  it("不正UUIDは 400、存在しないID・未定義種別は 404 を返す", async () => {
    expect((await updateMaster("skills", "not-a-uuid", { name: "Go" })).status).toBe(400);
    expect((await updateMaster("skills", uuidv7(), { name: "Go" })).status).toBe(404);
    expect((await updateMaster("unknown", uuidv7(), { name: "Go" })).status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
describe("[4.4] DELETE /admin/masters/:type/:id（マスタ削除）", () => {
  it("未使用のマスタを削除すると 204 を返し、DBから消える", async () => {
    const id = await insertMaster("credentials", "不要な資格");

    const res = await deleteMaster("credentials", id);
    expect(res.status).toBe(204);

    const { rows } = await pool.query("SELECT id FROM credentials WHERE id = $1", [id]);
    expect(rows).toHaveLength(0);
  });

  it("社員または座席に使用されているマスタは 409 で削除を拒否し、データも保持される", async () => {
    const deptId = await insertMaster("departments", "開発部");
    const locEmpId = await insertMaster("locations", "本社");
    const locSeatId = await insertMaster("locations", "技術センター");
    const posId = await insertMaster("positions", "部長");
    const skillId = await insertMaster("skills", "TypeScript");
    const credId = await insertMaster("credentials", "応用情報技術者");
    const expId = await insertMaster("experiences", "要件定義");
    const projId = await insertMaster("projects", "ポータル刷新");

    await insertSeat({
      locationId: locSeatId,
      floor: "3F",
      seatCode: "A-01",
      x: 20,
      y: 30,
    });
    await insertEmployee({
      loginId: "EMP010",
      departmentId: deptId,
      locationId: locEmpId,
      positionId: posId,
      skillIds: [skillId],
      credentialIds: [credId],
      experienceIds: [expId],
      projects: [{ projectId: projId, startDate: "2025-04-01" }],
    });

    expect((await deleteMaster("departments", deptId)).status).toBe(409);
    expect((await deleteMaster("locations", locEmpId)).status).toBe(409);
    expect((await deleteMaster("locations", locSeatId)).status).toBe(409);
    expect((await deleteMaster("positions", posId)).status).toBe(409);
    expect((await deleteMaster("skills", skillId)).status).toBe(409);
    expect((await deleteMaster("credentials", credId)).status).toBe(409);
    expect((await deleteMaster("experiences", expId)).status).toBe(409);
    expect((await deleteMaster("projects", projId)).status).toBe(409);

    // 座席が誤ってカスケード削除されていないことを確認
    const { rows: seatRows } = await pool.query("SELECT id FROM seats WHERE location_id = $1", [
      locSeatId,
    ]);
    expect(seatRows).toHaveLength(1);
  });

  it("不正UUIDは 400、存在しないID・未定義種別は 404 を返す", async () => {
    expect((await deleteMaster("locations", "bad-id")).status).toBe(400);
    expect((await deleteMaster("locations", uuidv7())).status).toBe(404);
    expect((await deleteMaster("unknown", uuidv7())).status).toBe(404);
  });
});
