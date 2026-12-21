/**
 * 仕様: docs/seed-data.md, docs/test-specification-report.md
 *       Seed データ（50名・230席・18件メッセージ）投入直後の結合シナリオ検証
 *       （BUG-001: Seed タイムスタンプと POST /messages のタイムゾーン不整合の回帰検知を含む）
 */
import { execFileSync } from "node:child_process";
import { beforeEach, describe, expect, it } from "vitest";
import { POST as loginRoute } from "@/app/api/v1/auth/login/route";
import { GET as employeesRoute } from "@/app/api/v1/employees/route";
import { GET as locationsRoute } from "@/app/api/v1/locations/route";
import { POST as messagesRoute } from "@/app/api/v1/messages/route";
import { GET as latestMessagesRoute } from "@/app/api/v1/messages/latest/route";
import { GET as seatsRoute } from "@/app/api/v1/seats/route";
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

  it("Seed 座席データ（5フロア×46席=230席・着席45席・空席185席）と既存割当の維持を検証する", async () => {
    const emp2Cookie = await loginAs("EMP002", "Password123!");

    const [locRes, seatsRes] = await Promise.all([
      send(locationsRoute, "/api/v1/locations", { cookie: emp2Cookie }),
      send(seatsRoute, "/api/v1/seats", { cookie: emp2Cookie }),
    ]);
    expect(locRes.status).toBe(200);
    expect(seatsRes.status).toBe(200);

    const locations = (await locRes.json()) as Array<{ id: string; name: string }>;
    const allSeats = (await seatsRes.json()) as Array<{
      id: string;
      locationId: string;
      floor: string;
      seatCode: string;
      x: number;
      y: number;
      employee: { id: string; employeeId: string; lastName: string; firstName: string } | null;
    }>;

    expect(allSeats).toHaveLength(230);
    const assignedSeats = allSeats.filter((s) => s.employee !== null);
    const vacantSeats = allSeats.filter((s) => s.employee === null);
    expect(assignedSeats).toHaveLength(45);
    expect(vacantSeats).toHaveLength(185);
    expect(
      allSeats.every(
        (s) =>
          Number.isInteger(s.x) &&
          s.x >= 0 &&
          s.x <= 100 &&
          Number.isInteger(s.y) &&
          s.y >= 0 &&
          s.y <= 100
      )
    ).toBe(true);

    // 5フロアそれぞれに46席ずつ配置されている
    const locNameById = new Map(locations.map((l) => [l.id, l.name]));
    const countsByFloor = new Map<string, number>();
    for (const seat of allSeats) {
      const key = `${locNameById.get(seat.locationId)}:${seat.floor}`;
      countsByFloor.set(key, (countsByFloor.get(key) ?? 0) + 1);
    }
    expect(Object.fromEntries(countsByFloor)).toEqual({
      "本社:1F": 46,
      "本社:2F": 46,
      "技術センター:3F": 46,
      "技術センター:4F": 46,
      "大阪支社:1F": 46,
    });

    // 技術センター3Fの既存割当（A-12, A-13）維持と追加エリア（A-16, B-05, C-04, D-04, E-01, F-01, G-01）の空席確認
    const tcId = locations.find((l) => l.name === "技術センター")!.id;
    const tc3fRes = await send(seatsRoute, `/api/v1/seats?locationId=${tcId}&floor=3F`, {
      cookie: emp2Cookie,
    });
    expect(tc3fRes.status).toBe(200);
    const tc3fSeats = (await tc3fRes.json()) as typeof allSeats;
    expect(tc3fSeats).toHaveLength(46);

    const byCode = new Map(tc3fSeats.map((s) => [s.seatCode, s]));
    expect(byCode.get("A-12")?.employee?.employeeId).toBe("EMP001");
    expect(byCode.get("A-13")?.employee?.employeeId).toBe("EMP002");
    for (const addedCode of [
      "A-16",
      "A-19",
      "B-05",
      "C-04",
      "D-04",
      "D-08",
      "E-01",
      "E-08",
      "F-01",
      "F-04",
      "G-01",
      "G-04",
    ]) {
      expect(byCode.get(addedCode)).toBeDefined();
      expect(byCode.get(addedCode)?.employee).toBeNull();
    }
  });
});
