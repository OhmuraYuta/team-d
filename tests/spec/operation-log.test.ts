/**
 * 仕様: AI_SPECIFICATION.md 6.3「操作ログ（監査ログ）およびログ収集基盤」
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as createEmployee } from "@/app/api/v1/admin/employees/route";
import {
  DELETE as deleteEmployee,
  PUT as updateEmployee,
} from "@/app/api/v1/admin/employees/[id]/route";
import { POST as createMaster } from "@/app/api/v1/admin/masters/[type]/route";
import {
  DELETE as deleteMaster,
  PUT as updateMaster,
} from "@/app/api/v1/admin/masters/[type]/[id]/route";
import { PUT as updateMaxFailedAttempts } from "@/app/api/v1/admin/settings/max-failed-attempts/route";
import { PUT as adminChangePassword } from "@/app/api/v1/admin/users/[id]/password/route";
import { POST as unlockUser } from "@/app/api/v1/admin/users/[id]/unlock/route";
import { POST as logoutRoute } from "@/app/api/v1/auth/logout/route";
import { PUT as changeOwnPassword } from "@/app/api/v1/auth/password/route";
import { GET as getDepartments } from "@/app/api/v1/departments/route";
import { GET as getEmployeeDetail } from "@/app/api/v1/employees/[id]/route";
import { PATCH as updateMyProfile } from "@/app/api/v1/employees/me/profile/route";
import { GET as searchEmployees } from "@/app/api/v1/employees/route";
import { POST as sendMessage } from "@/app/api/v1/messages/route";
import { pool } from "@/lib/db";
import { logOperation, type OperationLogEntry } from "@/lib/operation-log";
import {
  insertEmployee,
  login,
  loginAs,
  makeRequest,
  PASSWORD,
  runMiddleware,
  send,
} from "../helpers";

function createLogCapture() {
  const rawLines: string[] = [];
  const spy = vi.spyOn(process.stdout, "write").mockImplementation(((chunk: unknown) => {
    const text = typeof chunk === "string" ? chunk : Buffer.from(chunk as Uint8Array).toString();
    rawLines.push(text);
    return true;
  }) as typeof process.stdout.write);

  const getEntries = (): OperationLogEntry[] =>
    rawLines
      .join("")
      .split("\n")
      .filter((line) => line.trim().length > 0)
      .map((line) => {
        try {
          return JSON.parse(line) as OperationLogEntry;
        } catch {
          return null;
        }
      })
      .filter(
        (entry): entry is OperationLogEntry => entry !== null && entry.logType === "operation"
      );

  const getRawText = () => rawLines.join("");
  const clear = () => {
    rawLines.length = 0;
  };
  const restore = () => {
    spy.mockRestore();
  };

  return { getEntries, getRawText, clear, restore, spy };
}

let capture: ReturnType<typeof createLogCapture>;

beforeEach(() => {
  capture = createLogCapture();
});

afterEach(() => {
  capture.restore();
  vi.restoreAllMocks();
});

describe("[6.3] 操作ロガー単体仕様", () => {
  it("1イベント = 1行の JSON 構造化ログを必須フィールド付きで stdout へ出力する", () => {
    const req = makeRequest("/api/v1/admin/users/01907d72-f12a-7abc-bcde-1234567890ab/unlock", {
      method: "POST",
      headers: {
        "x-forwarded-for": "192.168.1.10, 10.0.0.1",
        "user-agent": "Mozilla/5.0 TestAgent",
      },
    });

    logOperation(req, {
      action: "ADMIN_USER_UNLOCK",
      result: "SUCCESS",
      status: 200,
      actor: {
        id: "01907d72-b7b5-7798-8cd3-4927b233a0c2",
        loginId: "EMP001",
        role: "ADMIN",
      },
      targetType: "employee",
      targetId: "01907d72-f12a-7abc-bcde-1234567890ab",
      metadata: { note: "manual unlock" },
    });

    const raw = capture.getRawText();
    expect(raw.endsWith("\n")).toBe(true);
    expect(raw.trim().split("\n")).toHaveLength(1);

    const [entry] = capture.getEntries();
    expect(entry).toMatchObject({
      level: "info",
      logType: "operation",
      action: "ADMIN_USER_UNLOCK",
      result: "SUCCESS",
      actorId: "01907d72-b7b5-7798-8cd3-4927b233a0c2",
      actorLoginId: "EMP001",
      actorRole: "ADMIN",
      targetType: "employee",
      targetId: "01907d72-f12a-7abc-bcde-1234567890ab",
      method: "POST",
      path: "/api/v1/admin/users/01907d72-f12a-7abc-bcde-1234567890ab/unlock",
      status: 200,
      ip: "192.168.1.10",
      userAgent: "Mozilla/5.0 TestAgent",
      metadata: { note: "manual unlock" },
    });
    expect(entry.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  it("X-Forwarded-For が無い場合は X-Real-IP を使用する", () => {
    const req = makeRequest("/api/v1/auth/login", {
      method: "POST",
      headers: { "x-real-ip": "10.20.30.40" },
    });

    logOperation(req, { action: "AUTH_LOGIN_FAILURE", result: "FAILURE", status: 401 });

    const [entry] = capture.getEntries();
    expect(entry.ip).toBe("10.20.30.40");
    expect(entry.level).toBe("warn");
  });

  it("機密情報（パスワード・JWT・Cookie・Authorization）を強制除外・マスクする", () => {
    const fakeJwt = "eyJhbGciOiJIUzI1NiJ9.eyJpZCI6IjEyMyJ9.signaturepart123";
    const req = makeRequest("/api/v1/auth/login", {
      method: "POST",
      headers: {
        cookie: `token=${fakeJwt}`,
        authorization: `Bearer ${fakeJwt}`,
      },
    });

    logOperation(req, {
      action: "AUTH_LOGIN_FAILURE",
      result: "FAILURE",
      status: 401,
      metadata: {
        password: "PlainPassword123",
        passwordHash: "$2a$10$abcdef",
        currentPassword: "OldPassword",
        newPassword: "NewPassword",
        token: fakeJwt,
        cookie: `token=${fakeJwt}`,
        authorization: `Bearer ${fakeJwt}`,
        nested: {
          secretKey: "top-secret",
          rawValue: fakeJwt,
          leakedBearer: "Bearer some-secret-token",
          safeField: "ok",
        },
      },
    });

    const raw = capture.getRawText();
    expect(raw).not.toContain("PlainPassword123");
    expect(raw).not.toContain("$2a$10$abcdef");
    expect(raw).not.toContain("OldPassword");
    expect(raw).not.toContain("NewPassword");
    expect(raw).not.toContain(fakeJwt);
    expect(raw).not.toContain("top-secret");
    expect(raw).not.toContain("some-secret-token");

    const [entry] = capture.getEntries();
    expect(entry.metadata).toEqual({
      nested: {
        rawValue: "[REDACTED]",
        leakedBearer: "[REDACTED]",
        safeField: "ok",
      },
    });
  });

  it("stdout 書き込みで例外が発生しても呼び出し元へ伝播させない（Fail-Open）", () => {
    capture.spy.mockImplementation(() => {
      throw new Error("stdout broken pipe");
    });

    const req = makeRequest("/api/v1/auth/logout", { method: "POST" });
    expect(() =>
      logOperation(req, { action: "AUTH_LOGOUT", result: "SUCCESS", status: 200 })
    ).not.toThrow();
  });
});

describe("[6.3] 認証・セキュリティ系操作ログ", () => {
  it("ログイン成功・失敗・アカウントロック発生・ロック済みアクセスを記録する", async () => {
    const empId = await insertEmployee({ loginId: "EMP001", role: "EMPLOYEE" });
    await pool.query(
      `INSERT INTO system_settings (key, value) VALUES ('max_failed_attempts', '2')
       ON CONFLICT (key) DO UPDATE SET value = '2'`
    );

    // 1. 存在しないユーザー → AUTH_LOGIN_FAILURE
    await login("NO_SUCH_USER", PASSWORD);
    // 2. パスワード不一致（1回目） → AUTH_LOGIN_FAILURE
    await login("EMP001", "WrongPassword1");
    // 3. パスワード不一致（2回目でロック到達） → AUTH_ACCOUNT_LOCKED
    await login("EMP001", "WrongPassword2");
    // 4. 既にロック済みへの試行 → AUTH_LOCKED_ACCESS
    await login("EMP001", PASSWORD);

    // ロック解除してログイン成功 → AUTH_LOGIN_SUCCESS
    await pool.query(`UPDATE employees SET is_locked = FALSE, failed_attempts = 0 WHERE id = $1`, [
      empId,
    ]);
    await login("EMP001", PASSWORD);

    const entries = capture.getEntries();
    expect(entries.map((e) => [e.action, e.result, e.level, e.status])).toEqual([
      ["AUTH_LOGIN_FAILURE", "FAILURE", "warn", 401],
      ["AUTH_LOGIN_FAILURE", "FAILURE", "warn", 401],
      ["AUTH_ACCOUNT_LOCKED", "FAILURE", "warn", 403],
      ["AUTH_LOCKED_ACCESS", "DENIED", "warn", 403],
      ["AUTH_LOGIN_SUCCESS", "SUCCESS", "info", 200],
    ]);

    expect(entries[0].actorLoginId).toBe("NO_SUCH_USER");
    expect(entries[4].actorId).toBe(empId);
    expect(entries[4].actorLoginId).toBe("EMP001");
    expect(capture.getRawText()).not.toContain(PASSWORD);
    expect(capture.getRawText()).not.toContain("WrongPassword1");
  });

  it("ログアウトおよび自身のパスワード変更（成功・失敗）を記録しパスワードを出力しない", async () => {
    const empId = await insertEmployee({ loginId: "EMP001", role: "EMPLOYEE" });
    const cookie = await loginAs("EMP001");
    capture.clear();

    // 現在パスワード不一致 → AUTH_PASSWORD_CHANGE (FAILURE)
    const failRes = await send(changeOwnPassword, "/api/v1/auth/password", {
      method: "PUT",
      cookie,
      body: { currentPassword: "WrongCurrentPassword", newPassword: "NewSecretPassword123" },
    });
    expect(failRes.status).toBe(400);

    // パスワード変更成功 → AUTH_PASSWORD_CHANGE (SUCCESS)
    const okRes = await send(changeOwnPassword, "/api/v1/auth/password", {
      method: "PUT",
      cookie,
      body: { currentPassword: PASSWORD, newPassword: "NewSecretPassword123" },
    });
    expect(okRes.status).toBe(200);

    // ログアウト → AUTH_LOGOUT (SUCCESS)
    const logoutRes = await send(logoutRoute, "/api/v1/auth/logout", {
      method: "POST",
      cookie,
    });
    expect(logoutRes.status).toBe(200);

    const entries = capture.getEntries();
    expect(entries.map((e) => [e.action, e.result, e.status])).toEqual([
      ["AUTH_PASSWORD_CHANGE", "FAILURE", 400],
      ["AUTH_PASSWORD_CHANGE", "SUCCESS", 200],
      ["AUTH_LOGOUT", "SUCCESS", 200],
    ]);
    expect(entries[2].actorId).toBe(empId);
    expect(capture.getRawText()).not.toContain("NewSecretPassword123");
    expect(capture.getRawText()).not.toContain("WrongCurrentPassword");
  });

  it("proxy.ts の未認証(401)・権限違反(403)・ロック済みアクセス(403)を記録する", async () => {
    const empId = await insertEmployee({ loginId: "EMP001", role: "EMPLOYEE" });
    const cookie = await loginAs("EMP001");
    capture.clear();

    // 未認証 API
    const unauthApi = await send(searchEmployees, "/api/v1/employees");
    expect(unauthApi.status).toBe(401);

    // 一般社員が管理者 API へアクセス
    const forbiddenApi = await send(
      updateMaxFailedAttempts,
      "/api/v1/admin/settings/max-failed-attempts",
      { method: "PUT", cookie, body: { maxFailedAttempts: 3 } }
    );
    expect(forbiddenApi.status).toBe(403);

    // 一般社員が管理者画面へアクセス
    const forbiddenPage = await runMiddleware(makeRequest("/admin", { cookie }));
    expect(forbiddenPage.status).toBe(307);

    // トークン発行後にロック → ロック済みアクセス
    await pool.query(`UPDATE employees SET is_locked = TRUE WHERE id = $1`, [empId]);
    const lockedApi = await send(searchEmployees, "/api/v1/employees", { cookie });
    expect(lockedApi.status).toBe(403);

    const entries = capture.getEntries();
    expect(entries.map((e) => [e.action, e.result, e.level, e.status])).toEqual([
      ["AUTH_UNAUTHORIZED", "DENIED", "warn", 401],
      ["AUTH_FORBIDDEN", "DENIED", "warn", 403],
      ["AUTH_FORBIDDEN", "DENIED", "warn", 307],
      ["AUTH_LOCKED_ACCESS", "DENIED", "warn", 403],
    ]);
  });
});

describe("[6.3] 管理者操作・一般社員更新系操作ログおよび読み取り系除外", () => {
  it("管理者による社員 CRUD・パスワード変更・ロック解除・設定変更・マスタ CRUD を記録する", async () => {
    const adminId = await insertEmployee({ loginId: "ADMIN01", role: "ADMIN" });
    const adminCookie = await loginAs("ADMIN01");
    capture.clear();

    // 社員登録
    const createRes = await send(createEmployee, "/api/v1/admin/employees", {
      method: "POST",
      cookie: adminCookie,
      body: {
        loginId: "EMP900",
        password: "InitPassword123",
        lastName: "新規",
        firstName: "花子",
        email: "emp900@example.com",
        role: "EMPLOYEE",
      },
    });
    expect(createRes.status).toBe(201);
    const { id: createdId } = (await createRes.json()) as { id: string };

    // 社員更新
    const updateRes = await send(updateEmployee, `/api/v1/admin/employees/${createdId}`, {
      method: "PUT",
      cookie: adminCookie,
      params: { id: createdId },
      body: { lastName: "更新" },
    });
    expect(updateRes.status).toBe(200);

    // 他社員パスワード変更
    const pwRes = await send(adminChangePassword, `/api/v1/admin/users/${createdId}/password`, {
      method: "PUT",
      cookie: adminCookie,
      params: { id: createdId },
      body: { newPassword: "AdminSetPassword123" },
    });
    expect(pwRes.status).toBe(200);

    // アカウントロック解除
    const unlockRes = await send(unlockUser, `/api/v1/admin/users/${createdId}/unlock`, {
      method: "POST",
      cookie: adminCookie,
      params: { id: createdId },
    });
    expect(unlockRes.status).toBe(200);

    // ログイン失敗許容回数変更
    const settingRes = await send(
      updateMaxFailedAttempts,
      "/api/v1/admin/settings/max-failed-attempts",
      {
        method: "PUT",
        cookie: adminCookie,
        body: { maxFailedAttempts: 7 },
      }
    );
    expect(settingRes.status).toBe(200);

    // マスタ登録・更新・削除
    const masterCreateRes = await send(createMaster, "/api/v1/admin/masters/departments", {
      method: "POST",
      cookie: adminCookie,
      params: { type: "departments" },
      body: { name: "監査部" },
    });
    expect(masterCreateRes.status).toBe(201);
    const { item: createdMaster } = (await masterCreateRes.json()) as {
      item: { id: string; name: string };
    };

    const masterUpdateRes = await send(
      updateMaster,
      `/api/v1/admin/masters/departments/${createdMaster.id}`,
      {
        method: "PUT",
        cookie: adminCookie,
        params: { type: "departments", id: createdMaster.id },
        body: { name: "内部監査部" },
      }
    );
    expect(masterUpdateRes.status).toBe(200);

    const masterDeleteRes = await send(
      deleteMaster,
      `/api/v1/admin/masters/departments/${createdMaster.id}`,
      {
        method: "DELETE",
        cookie: adminCookie,
        params: { type: "departments", id: createdMaster.id },
      }
    );
    expect(masterDeleteRes.status).toBe(204);

    // 社員削除
    const deleteRes = await send(deleteEmployee, `/api/v1/admin/employees/${createdId}`, {
      method: "DELETE",
      cookie: adminCookie,
      params: { id: createdId },
    });
    expect(deleteRes.status).toBe(204);

    const entries = capture.getEntries();
    expect(entries.map((e) => [e.action, e.result, e.status, e.targetType])).toEqual([
      ["ADMIN_EMPLOYEE_CREATE", "SUCCESS", 201, "employee"],
      ["ADMIN_EMPLOYEE_UPDATE", "SUCCESS", 200, "employee"],
      ["ADMIN_USER_PASSWORD_CHANGE", "SUCCESS", 200, "employee"],
      ["ADMIN_USER_UNLOCK", "SUCCESS", 200, "employee"],
      ["ADMIN_SETTING_MAX_FAILED_ATTEMPTS_UPDATE", "SUCCESS", 200, "system_setting"],
      ["ADMIN_MASTER_CREATE", "SUCCESS", 201, "master_departments"],
      ["ADMIN_MASTER_UPDATE", "SUCCESS", 200, "master_departments"],
      ["ADMIN_MASTER_DELETE", "SUCCESS", 204, "master_departments"],
      ["ADMIN_EMPLOYEE_DELETE", "SUCCESS", 204, "employee"],
    ]);

    expect(entries.every((e) => e.actorId === adminId && e.actorRole === "ADMIN")).toBe(true);
    expect(entries[4].metadata).toEqual({
      key: "max_failed_attempts",
      before: 5,
      after: 7,
    });
    expect(capture.getRawText()).not.toContain("InitPassword123");
    expect(capture.getRawText()).not.toContain("AdminSetPassword123");
  });

  it("一般社員のプロフィール更新・ありがとうメッセージ送信を記録する（メッセージ本文は出力しない）", async () => {
    const emp1Id = await insertEmployee({ loginId: "EMP001", role: "EMPLOYEE" });
    const emp2Id = await insertEmployee({ loginId: "EMP002", role: "EMPLOYEE" });
    const cookie = await loginAs("EMP001");
    capture.clear();

    const profileRes = await send(updateMyProfile, "/api/v1/employees/me/profile", {
      method: "PATCH",
      cookie,
      body: { selfPR: "よろしくお願いします", hobbyInfo: "登山" },
    });
    expect(profileRes.status).toBe(200);

    const msgRes = await send(sendMessage, "/api/v1/messages", {
      method: "POST",
      cookie,
      body: { receiverId: emp2Id, content: "いつもサポートありがとうございます！" },
    });
    expect(msgRes.status).toBe(201);

    const entries = capture.getEntries();
    expect(entries.map((e) => [e.action, e.result, e.status, e.targetType])).toEqual([
      ["EMPLOYEE_PROFILE_UPDATE", "SUCCESS", 200, "employee"],
      ["MESSAGE_SEND", "SUCCESS", 201, "message"],
    ]);
    expect(entries[0].actorId).toBe(emp1Id);
    expect(entries[0].metadata).toEqual({ updatedFields: ["selfPR", "hobbyInfo"] });
    expect(entries[1].metadata).toEqual({ receiverId: emp2Id });
    expect(capture.getRawText()).not.toContain("いつもサポートありがとうございます！");
  });

  it("読み取り・閲覧系 API（社員検索・社員詳細・マスタ一覧）では操作ログを出力しない", async () => {
    const empId = await insertEmployee({ loginId: "EMP001", role: "EMPLOYEE" });
    const cookie = await loginAs("EMP001");
    capture.clear();

    expect((await send(searchEmployees, "/api/v1/employees", { cookie })).status).toBe(200);
    expect(
      (
        await send(getEmployeeDetail, `/api/v1/employees/${empId}`, {
          cookie,
          params: { id: empId },
        })
      ).status
    ).toBe(200);
    expect((await send(getDepartments, "/api/v1/departments", { cookie })).status).toBe(200);

    expect(capture.getEntries()).toHaveLength(0);
  });
});
