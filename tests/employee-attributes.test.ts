import { describe, expect, it } from "vitest";
import { uuidv7 } from "uuidv7";
import { GET as getSkillsRoute } from "@/app/api/v1/skills/route";
import { GET as getCredentialsRoute } from "@/app/api/v1/credentials/route";
import { GET as getExperiencesRoute } from "@/app/api/v1/experiences/route";
import { GET as getProjectsRoute } from "@/app/api/v1/projects/route";
import { GET as searchEmployeesRoute } from "@/app/api/v1/employees/route";
import { GET as getEmployeeDetailRoute } from "@/app/api/v1/employees/[id]/route";
import { POST as createEmployeeRoute } from "@/app/api/v1/admin/employees/route";
import { PUT as updateEmployeeRoute } from "@/app/api/v1/admin/employees/[id]/route";
import {
  readHomeSearch,
  toSearchForm,
  toSearchParams,
  writeHomeSearch,
} from "@/components/employee-search/search-form";
import { insertEmployee, insertMaster, loginAs, send } from "./helpers";

describe("マスタ一覧取得API (skills / credentials / experiences / projects)", () => {
  it("未認証リクエストは401を返す", async () => {
    for (const [handler, path] of [
      [getSkillsRoute, "/api/v1/skills"],
      [getCredentialsRoute, "/api/v1/credentials"],
      [getExperiencesRoute, "/api/v1/experiences"],
      [getProjectsRoute, "/api/v1/projects"],
    ] as const) {
      const res = await send(handler, path);
      expect(res.status).toBe(401);
    }
  });

  it("認証済みリクエストで各マスタ一覧を name 昇順で返す", async () => {
    await insertEmployee({ loginId: "EMP001" });
    const cookie = await loginAs("EMP001");

    const tsId = await insertMaster("skills", "TypeScript");
    const reactId = await insertMaster("skills", "React");
    const apId = await insertMaster("credentials", "応用情報技術者");
    const awsId = await insertMaster("credentials", "AWS SAP");
    const reqId = await insertMaster("experiences", "要件定義");
    const designId = await insertMaster("experiences", "システム設計");
    const pj2Id = await insertMaster("projects", "新製品制御システム開発");
    const pj1Id = await insertMaster("projects", "社内ポータル刷新");

    const skillsRes = await send(getSkillsRoute, "/api/v1/skills", { cookie });
    expect(skillsRes.status).toBe(200);
    expect(await skillsRes.json()).toEqual([
      { id: reactId, name: "React" },
      { id: tsId, name: "TypeScript" },
    ]);

    const credsRes = await send(getCredentialsRoute, "/api/v1/credentials", { cookie });
    expect(credsRes.status).toBe(200);
    expect(await credsRes.json()).toEqual([
      { id: awsId, name: "AWS SAP" },
      { id: apId, name: "応用情報技術者" },
    ]);

    const expRes = await send(getExperiencesRoute, "/api/v1/experiences", { cookie });
    expect(expRes.status).toBe(200);
    expect(await expRes.json()).toEqual([
      { id: designId, name: "システム設計" },
      { id: reqId, name: "要件定義" },
    ]);

    const projRes = await send(getProjectsRoute, "/api/v1/projects", { cookie });
    expect(projRes.status).toBe(200);
    expect(await projRes.json()).toEqual([
      { id: pj1Id, name: "社内ポータル刷新" },
      { id: pj2Id, name: "新製品制御システム開発" },
    ]);
  });
});

describe("社員検索・詳細API (複数UUID AND検索 / experiences・projects詳細返却)", () => {
  it("skill / credential / experience / project の複数UUID指定でAND検索できる", async () => {
    const reactId = await insertMaster("skills", "React");
    const tsId = await insertMaster("skills", "TypeScript");
    const awsId = await insertMaster("credentials", "AWS SAP");
    const apId = await insertMaster("credentials", "応用情報技術者");
    const designId = await insertMaster("experiences", "システム設計");
    const leadId = await insertMaster("experiences", "チームリード");
    const pj1Id = await insertMaster("projects", "社内ポータル刷新");
    const pj2Id = await insertMaster("projects", "新製品制御システム開発");

    const emp1Id = await insertEmployee({
      loginId: "EMP001",
      lastName: "大村",
      firstName: "悠太",
      skillIds: [reactId, tsId],
      credentialIds: [awsId, apId],
      experienceIds: [designId, leadId],
      projects: [
        { projectId: pj1Id, startDate: "2024-04-01", endDate: "2025-03-31" },
        { projectId: pj2Id, startDate: "2025-04-01", endDate: "2026-03-31" },
      ],
    });
    await insertEmployee({
      loginId: "EMP002",
      lastName: "青木",
      firstName: "大隼",
      skillIds: [reactId],
      credentialIds: [apId],
      experienceIds: [designId],
      projects: [{ projectId: pj2Id, startDate: "2025-04-01", endDate: null }],
    });

    const cookie = await loginAs("EMP001");

    const skillBoth = await send(
      searchEmployeesRoute,
      `/api/v1/employees?skill=${reactId}&skill=${tsId}`,
      { cookie }
    );
    expect(skillBoth.status).toBe(200);
    const skillBody = await skillBoth.json();
    expect(skillBody.totalCount).toBe(1);
    expect(skillBody.results[0].id).toBe(emp1Id);

    const expBoth = await send(
      searchEmployeesRoute,
      `/api/v1/employees?experience=${designId}&experience=${leadId}`,
      { cookie }
    );
    expect(expBoth.status).toBe(200);
    const expBody = await expBoth.json();
    expect(expBody.totalCount).toBe(1);
    expect(expBody.results[0].id).toBe(emp1Id);

    const projBoth = await send(
      searchEmployeesRoute,
      `/api/v1/employees?project=${pj1Id}&project=${pj2Id}`,
      { cookie }
    );
    expect(projBoth.status).toBe(200);
    const projBody = await projBoth.json();
    expect(projBody.totalCount).toBe(1);
    expect(projBody.results[0].id).toBe(emp1Id);

    const credBoth = await send(
      searchEmployeesRoute,
      `/api/v1/employees?credential=${awsId}&credential=${apId}`,
      { cookie }
    );
    expect(credBoth.status).toBe(200);
    const credBody = await credBoth.json();
    expect(credBody.totalCount).toBe(1);
    expect(credBody.results[0].id).toBe(emp1Id);

    // 社員詳細レスポンスの experiences (string[]) と projects (期間付き、startDate降順)
    const detailRes = await send(getEmployeeDetailRoute, `/api/v1/employees/${emp1Id}`, {
      cookie,
      params: { id: emp1Id },
    });
    expect(detailRes.status).toBe(200);
    const detail = await detailRes.json();
    expect(detail.experiences).toEqual(["システム設計", "チームリード"]);
    expect(detail.projects).toEqual([
      { name: "新製品制御システム開発", startDate: "2025-04-01", endDate: "2026-03-31" },
      { name: "社内ポータル刷新", startDate: "2024-04-01", endDate: "2025-03-31" },
    ]);
  });

  it("skill / credential / experience / project にUUIDv7以外を指定すると400を返す", async () => {
    await insertEmployee({ loginId: "EMP001" });
    const cookie = await loginAs("EMP001");

    for (const param of ["skill", "credential", "experience", "project"]) {
      const res = await send(searchEmployeesRoute, `/api/v1/employees?${param}=not-a-uuid`, {
        cookie,
      });
      expect(res.status).toBe(400);
    }
  });
});

describe("管理者社員登録・更新API (experiences / projects)", () => {
  it("POST / PUT で experiences(UUIDv7[]) と projects({ projectId, startDate, endDate }[]) を登録・更新できる", async () => {
    await insertEmployee({ loginId: "ADMIN01", role: "ADMIN" });
    const cookie = await loginAs("ADMIN01");

    const exp1 = await insertMaster("experiences", "要件定義");
    const exp2 = await insertMaster("experiences", "システム設計");
    const pj1 = await insertMaster("projects", "新製品制御システム開発");
    const pj2 = await insertMaster("projects", "社内ポータル刷新");

    const createRes = await send(createEmployeeRoute, "/api/v1/admin/employees", {
      method: "POST",
      cookie,
      body: {
        loginId: "EMP100",
        password: "Password123!",
        lastName: "山田",
        firstName: "花子",
        email: "hanako.yamada@example.com",
        experiences: [exp1],
        projects: [{ projectId: pj1, startDate: "2025-04-01", endDate: "2026-03-31" }],
      },
    });
    expect(createRes.status).toBe(201);
    const { id } = await createRes.json();

    const updateRes = await send(updateEmployeeRoute, `/api/v1/admin/employees/${id}`, {
      method: "PUT",
      cookie,
      params: { id },
      body: {
        experiences: [exp1, exp2],
        projects: [{ projectId: pj2, startDate: "2024-04-01", endDate: null }],
      },
    });
    expect(updateRes.status).toBe(200);

    const detailRes = await send(getEmployeeDetailRoute, `/api/v1/employees/${id}`, {
      cookie,
      params: { id },
    });
    const detail = await detailRes.json();
    expect(detail.experiences).toEqual(["システム設計", "要件定義"]);
    expect(detail.projects).toEqual([
      { name: "社内ポータル刷新", startDate: "2024-04-01", endDate: null },
    ]);
  });

  it("projects の projectId 重複・startDate > endDate は 400 を返す", async () => {
    await insertEmployee({ loginId: "ADMIN01", role: "ADMIN" });
    const targetId = await insertEmployee({ loginId: "EMP200" });
    const cookie = await loginAs("ADMIN01");
    const pj1 = await insertMaster("projects", "新製品制御システム開発");

    const dupCreate = await send(createEmployeeRoute, "/api/v1/admin/employees", {
      method: "POST",
      cookie,
      body: {
        loginId: "EMP201",
        password: "Password123!",
        lastName: "テスト",
        firstName: "重複",
        email: "dup@example.com",
        projects: [
          { projectId: pj1, startDate: "2024-04-01" },
          { projectId: pj1, startDate: "2025-04-01" },
        ],
      },
    });
    expect(dupCreate.status).toBe(400);

    const reversedRange = await send(updateEmployeeRoute, `/api/v1/admin/employees/${targetId}`, {
      method: "PUT",
      cookie,
      params: { id: targetId },
      body: {
        projects: [{ projectId: pj1, startDate: "2026-04-01", endDate: "2025-03-31" }],
      },
    });
    expect(reversedRange.status).toBe(400);

    const unknownExp = await send(updateEmployeeRoute, `/api/v1/admin/employees/${targetId}`, {
      method: "PUT",
      cookie,
      params: { id: targetId },
      body: {
        experiences: [uuidv7()],
      },
    });
    expect(unknownExp.status).toBe(400);
  });
});

describe("検索フォーム URL 変換ヘルパー (search-form)", () => {
  it("perPage 未指定時はデフォルト20件となり、20件のときは URL クエリから省略される", () => {
    expect(readHomeSearch(new URLSearchParams())).toEqual({
      params: {},
      page: 1,
      perPage: 20,
    });
    expect(readHomeSearch(new URLSearchParams("perPage=999")).perPage).toBe(20);
    expect(readHomeSearch(new URLSearchParams("limit=50")).perPage).toBe(20);
    expect(readHomeSearch(new URLSearchParams("page=10000")).page).toBe(10000);
    expect(readHomeSearch(new URLSearchParams("page=10001")).page).toBe(1);

    expect(writeHomeSearch({ params: {}, page: 1, perPage: 20 })).toBe("");
    expect(writeHomeSearch({ params: {}, page: 1, perPage: 50 })).toBe("perPage=50");
    expect(readHomeSearch(new URLSearchParams("perPage=50")).perPage).toBe(50);
  });

  it("複数選択配列 (skill / credential / experience / project) をURLクエリと相互変換できる", () => {
    const s1 = uuidv7();
    const s2 = uuidv7();
    const e1 = uuidv7();
    const p1 = uuidv7();

    const qs = writeHomeSearch({
      params: { lastName: "大村", skill: [s1, s2], experience: [e1], project: [p1] },
      page: 2,
      perPage: 20,
    });
    const parsed = readHomeSearch(new URLSearchParams(qs));
    expect(parsed).toEqual({
      params: { lastName: "大村", skill: [s1, s2], experience: [e1], project: [p1] },
      page: 2,
      perPage: 20,
    });

    const form = toSearchForm(parsed.params);
    expect(form.skill).toEqual([s1, s2]);
    expect(toSearchParams(form)).toEqual(parsed.params);
  });
});
