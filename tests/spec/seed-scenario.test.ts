/**
 * 仕様: docs/seed-data.md, docs/test-specification-report.md
 *       Seed データ（50名・70席・18件メッセージ）投入直後の結合シナリオ検証
 *       （BUG-001: Seed タイムスタンプと POST /messages のタイムゾーン不整合の回帰検知を含む）
 */
import { execFileSync } from "node:child_process";
import { beforeEach, describe, expect, it } from "vitest";
import { POST as loginRoute } from "@/app/api/v1/auth/login/route";
import { GET as employeesRoute } from "@/app/api/v1/employees/route";
import { POST as messagesRoute } from "@/app/api/v1/messages/route";
import { GET as latestMessagesRoute } from "@/app/api/v1/messages/latest/route";
import { pool } from "@/lib/db";
import { loginAs, send } from "../helpers";

function runSeedAgainstTestDb() {
  execFileSync("npx", ["tsx", "scripts/seed.ts"], {
    env: { ...process.env },
    stdio: "pipe",
  });
}

describe("Seed データ連携シナリオ結合テスト", () => {
  beforeEach(() => {
    runSeedAgainstTestDb();
  });

  it("TC-EMP-001 / TC-AUTH-005 / TC-AUTH-006: Seed 50名検索・失敗途中アカウントのロック遷移・ロック済み拒否", async () => {
    const emp2Cookie = await loginAs("EMP002", "Password123!");

    // 50名無条件検索（isLocked 非含有）
    const listRes = await send(employeesRoute, "/api/v1/employees", { cookie: emp2Cookie });
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.totalCount).toBe(50);
    expect(listBody.totalPages).toBe(3);
    expect(listBody.results).toHaveLength(20);
    expect(listBody.results.every((e: Record<string, unknown>) => !("isLocked" in e))).toBe(true);

    // ロック済み EMP049 は正しいパスワードでも 403 ACCOUNT_LOCKED
    const lockedRes = await send(loginRoute, "/api/v1/auth/login", {
      method: "POST",
      body: { employeeId: "EMP049", password: "Password123!" },
    });
    expect(lockedRes.status).toBe(403);
    expect((await lockedRes.json()).error).toBe("ACCOUNT_LOCKED");

    // 失敗途中 EMP048 (failed_attempts=3) は2回失敗でロックされる
    const fail4 = await send(loginRoute, "/api/v1/auth/login", {
      method: "POST",
      body: { employeeId: "EMP048", password: "WrongPassword1!" },
    });
    expect(fail4.status).toBe(401);
    const fail5 = await send(loginRoute, "/api/v1/auth/login", {
      method: "POST",
      body: { employeeId: "EMP048", password: "WrongPassword2!" },
    });
    expect(fail5.status).toBe(403);
    expect((await fail5.json()).error).toBe("ACCOUNT_LOCKED");
  });

  it("TC-MSG-002 (BUG-001回帰テスト): Seed投入直後に送信したありがとうメッセージがタイムライン先頭（1件目）に表示される", async () => {
    const emp2Cookie = await loginAs("EMP002", "Password123!");
    const emp1Row = await pool.query<{ id: string }>(
      "SELECT id FROM employees WHERE login_id = 'EMP001'"
    );
    const emp1Id = emp1Row.rows[0].id;

    const content = "Seed投入直後のありがとうメッセージ検証";
    const postRes = await send(messagesRoute, "/api/v1/messages", {
      method: "POST",
      cookie: emp2Cookie,
      body: { receiverId: emp1Id, content },
    });
    expect(postRes.status).toBe(201);
    const { messageId } = await postRes.json();

    const latestRes = await send(latestMessagesRoute, "/api/v1/messages/latest", {
      cookie: emp2Cookie,
    });
    expect(latestRes.status).toBe(200);
    const latest = await latestRes.json();
    expect(latest).toHaveLength(5);
    expect(latest[0].id).toBe(messageId);
    expect(latest[0].content).toBe(content);
  });
});
