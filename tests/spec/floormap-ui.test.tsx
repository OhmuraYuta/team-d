// @vitest-environment jsdom
/**
 * 仕様: AI_SPECIFICATION.md 5.3「社員詳細画面（座席確認）」, 5.4「フロアマップ画面」
 *       docs/test-specification-report.md TC-MAP-001〜TC-MAP-006
 */
import { useEffect, type ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import FloorMapPage from "@/app/(app)/floor-map/page";
import { EmployeeDetailView } from "@/app/(app)/employees/_components/EmployeeDetailView";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import type { AuthUser, EmployeeDetail } from "@/lib/types";

const pushMock = vi.fn();
const replaceMock = vi.fn();
const routerMock = { push: pushMock, replace: replaceMock, back: vi.fn() };
let currentEmployeeIdParam: string | null = null;

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  useSearchParams: () => ({
    get: (key: string) => (key === "employeeId" ? currentEmployeeIdParam : null),
  }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const EMP1_ID = "01907d72-b7b5-7798-8cd3-4927b233a0c2";
const EMP2_ID = "01907d72-f12a-7abc-bcde-1234567890ab";
const EMP46_ID = "01907d72-f12a-7abc-bcde-123456789046";
const LOC_HQ = "01907d72-0001-7000-8000-000000000001";
const LOC_TC = "01907d72-0001-7000-8000-000000000002";
const LOC_OS = "01907d72-0001-7000-8000-000000000003";

const EMP2_USER: AuthUser = {
  id: EMP2_ID,
  employeeId: "EMP002",
  lastName: "青木",
  firstName: "大隼",
  role: "EMPLOYEE",
};

const EMP1_DETAIL: EmployeeDetail = {
  id: EMP1_ID,
  employeeId: "EMP001",
  lastName: "大村",
  firstName: "悠太",
  email: "yuta.ohmura@example.com",
  department: "技術開発部",
  location: "技術センター",
  position: "チーフエンジニア",
  photoUrl: null,
  skills: ["React", "PostgreSQL"],
  credentials: ["応用情報技術者"],
  experiences: ["システム設計"],
  projects: [{ name: "新製品制御システム開発", startDate: "2025-04-01", endDate: "2026-03-31" }],
  selfPR: "フルスタック開発",
  hobbyInfo: "キャンプ",
  seat: {
    id: "01907d74-e3ba-7abc-bcde-555555555512",
    locationId: LOC_TC,
    floor: "3F",
    seatCode: "A-12",
    x: 25,
    y: 12,
  },
};

const EMP2_DETAIL: EmployeeDetail = {
  id: EMP2_ID,
  employeeId: "EMP002",
  lastName: "青木",
  firstName: "大隼",
  email: "hiroto.aoki@example.com",
  department: "技術開発部",
  location: "技術センター",
  position: "エンジニア",
  photoUrl: null,
  skills: ["TypeScript"],
  credentials: [],
  experiences: [],
  projects: [],
  selfPR: "",
  hobbyInfo: "",
  seat: {
    id: "01907d74-e3ba-7abc-bcde-555555555513",
    locationId: LOC_TC,
    floor: "3F",
    seatCode: "A-13",
    x: 35,
    y: 12,
  },
};

const EMP46_DETAIL: EmployeeDetail = {
  id: EMP46_ID,
  employeeId: "EMP046",
  lastName: "中川",
  firstName: "真司",
  email: "shinji.nakagawa@example.com",
  department: "営業部",
  location: "本社",
  position: "一般社員",
  photoUrl: null,
  skills: [],
  credentials: [],
  experiences: [],
  projects: [],
  selfPR: "",
  hobbyInfo: "",
  seat: null,
};

function SignedIn({ user, children }: { user: AuthUser; children: ReactNode }) {
  const { signIn } = useAuth();
  useEffect(() => {
    signIn(user);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <>{children}</>;
}

const fetchMock = vi.fn();

function build14Seats(
  locId: string,
  floor: string,
  assigned: Array<{
    code: string;
    emp: { id: string; employeeId: string; lastName: string; firstName: string };
  }> = []
) {
  return Array.from({ length: 14 }, (_, i) => {
    const code =
      i < 4 ? `A-0${i + 1}` : i < 8 ? `B-0${i - 3}` : i < 11 ? `C-0${i - 7}` : `D-0${i - 10}`;
    const match = assigned.find((a) => a.code === code);
    return {
      id: `01907d74-0000-7000-8000-0000000000${String(i).padStart(2, "0")}`,
      locationId: locId,
      floor,
      seatCode: code,
      x: 10 + i * 5,
      y: 20,
      employee: match?.emp ?? null,
    };
  });
}

function setupFloorMapFetch() {
  const tc3f = [
    {
      id: EMP1_DETAIL.seat!.id,
      locationId: LOC_TC,
      floor: "3F",
      seatCode: "A-12",
      x: 25,
      y: 12,
      employee: { id: EMP1_ID, employeeId: "EMP001", lastName: "大村", firstName: "悠太" },
    },
    {
      id: EMP2_DETAIL.seat!.id,
      locationId: LOC_TC,
      floor: "3F",
      seatCode: "A-13",
      x: 35,
      y: 12,
      employee: { id: EMP2_ID, employeeId: "EMP002", lastName: "青木", firstName: "大隼" },
    },
    {
      id: "01907d74-e3ba-7abc-bcde-5555555555b4",
      locationId: LOC_TC,
      floor: "3F",
      seatCode: "B-04",
      x: 50,
      y: 50,
      employee: null,
    },
    ...build14Seats(LOC_TC, "3F")
      .filter((s) => s.seatCode !== "B-04")
      .slice(0, 11),
  ];
  const hq1f = build14Seats(LOC_HQ, "1F", [
    {
      code: "A-01",
      emp: { id: EMP1_ID, employeeId: "EMP001", lastName: "大村", firstName: "悠太" },
    },
  ]);
  const hq2f = build14Seats(LOC_HQ, "2F");
  const os1f = build14Seats(LOC_OS, "1F");

  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url = String(input);
    const json = (data: unknown) =>
      Promise.resolve(new Response(JSON.stringify(data), { status: 200 }));
    if (url.endsWith("/api/v1/locations")) {
      return json([
        { id: LOC_HQ, name: "本社" },
        { id: LOC_TC, name: "技術センター" },
        { id: LOC_OS, name: "大阪支社" },
      ]);
    }
    if (url.endsWith(`/api/v1/employees/${EMP1_ID}`)) return json(EMP1_DETAIL);
    if (url.endsWith(`/api/v1/employees/${EMP2_ID}`)) return json(EMP2_DETAIL);
    if (url.includes(`/api/v1/seats?locationId=${LOC_TC}&floor=3F`)) return json(tc3f);
    if (url.includes(`/api/v1/seats?locationId=${LOC_TC}`)) return json(tc3f);
    if (url.includes(`/api/v1/seats?locationId=${LOC_HQ}&floor=1F`)) return json(hq1f);
    if (url.includes(`/api/v1/seats?locationId=${LOC_HQ}&floor=2F`)) return json(hq2f);
    if (url.includes(`/api/v1/seats?locationId=${LOC_HQ}`)) return json([...hq1f, ...hq2f]);
    if (url.includes(`/api/v1/seats?locationId=${LOC_OS}&floor=1F`)) return json(os1f);
    if (url.includes(`/api/v1/seats?locationId=${LOC_OS}`)) return json(os1f);
    return json({});
  });
}

beforeEach(() => {
  currentEmployeeIdParam = null;
  vi.stubGlobal("fetch", fetchMock);
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((q: string) => ({
      matches: q.includes("1024px"),
      media: q,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  pushMock.mockReset();
  replaceMock.mockReset();
});

describe("フロアマップ画面 UI (TC-MAP-001〜TC-MAP-006)", () => {
  it("TC-MAP-001 / TC-MAP-002: employeeId指定遷移で対象座席を青い枠線で強調し、詳細画面への逆遷移リンクを持つ", async () => {
    currentEmployeeIdParam = EMP1_ID;
    setupFloorMapFetch();

    render(
      <AuthProvider>
        <SignedIn user={EMP2_USER}>
          <FloorMapPage />
        </SignedIn>
      </AuthProvider>
    );

    const seatBtn = await screen.findByRole("button", { name: "座席 A-12" });
    await waitFor(() => {
      expect(seatBtn.getAttribute("aria-pressed")).toBe("true");
      expect(seatBtn.className).toContain("ring-[#1750a8]");
    });
    expect(screen.getAllByText("大村 悠太").length).toBeGreaterThan(0);

    const detailLinks = screen.getAllByRole("link", { name: /社員の詳細を見る/ });
    expect(detailLinks.some((a) => a.getAttribute("href") === `/employees/${EMP1_ID}`)).toBe(true);
  });

  it("TC-MAP-003〜TC-MAP-005: 直接遷移時の初期選択、拠点・フロア切替（14席）、着席済み/空席クリック切替", async () => {
    const user = userEvent.setup();
    setupFloorMapFetch();

    render(
      <AuthProvider>
        <SignedIn user={EMP2_USER}>
          <FloorMapPage />
        </SignedIn>
      </AuthProvider>
    );

    // TC-MAP-003: クエリなし直接遷移で先頭の割り当て済み座席 A-01 が選択される
    const a01 = await screen.findByRole("button", { name: "座席 A-01" });
    await waitFor(() => expect(a01.getAttribute("aria-pressed")).toBe("true"));
    expect(screen.getAllByText("大村 悠太").length).toBeGreaterThan(0);

    // TC-MAP-004: 本社 2F / 大阪支社 1F 切替で各14席が表示される
    await user.click(screen.getByRole("button", { name: "2F" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: /^座席 / })).toHaveLength(14));

    fireEvent.click(screen.getByText("大阪支社").closest("summary")!);
    await waitFor(() => expect(screen.getAllByRole("button", { name: /^座席 / })).toHaveLength(14));

    // TC-MAP-005: 技術センター 3F で A-13 クリック→青木 大隼、空席 B-04 クリック→社員未選択
    fireEvent.click(screen.getAllByText("技術センター")[0].closest("summary")!);
    const a12 = await screen.findByRole("button", { name: "座席 A-12" });
    await waitFor(() => expect(a12.getAttribute("aria-pressed")).toBe("true"));

    const a13 = screen.getByRole("button", { name: "座席 A-13" });
    fireEvent.click(a13);
    await waitFor(() => {
      expect(a13.getAttribute("aria-pressed")).toBe("true");
      expect(screen.getAllByText("青木 大隼").length).toBeGreaterThan(0);
    });

    const b04 = screen.getByRole("button", { name: "座席 B-04" });
    fireEvent.click(b04);
    await waitFor(() => {
      expect(b04.getAttribute("aria-pressed")).toBe("true");
      expect(screen.getAllByText("社員未選択").length).toBeGreaterThan(0);
    });
  });

  it("TC-MAP-006: 座席未割当社員の詳細画面では「座席を確認する」リンクが表示されない", () => {
    render(
      <AuthProvider>
        <SignedIn user={EMP2_USER}>
          <EmployeeDetailView employee={EMP46_DETAIL} />
        </SignedIn>
      </AuthProvider>
    );

    expect(screen.queryByRole("link", { name: /座席を確認する/ })).toBeNull();
  });
});
