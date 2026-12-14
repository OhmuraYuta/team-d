// @vitest-environment jsdom
/**
 * 仕様: AI_SPECIFICATION.md 2「ロールと権限」, 4.4「PUT /admin/employees/:id」, 5.3「社員詳細画面」
 *       docs/openapi.yaml GET/PUT /admin/employees/{id}
 */
import { useEffect, type ReactNode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import EmployeeDetailPage from "@/app/(app)/employees/[id]/page";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import type { AdminEmployeeDetail, AuthUser, EmployeeDetail } from "@/lib/types";

let targetEmployeeId = "";
const pushMock = vi.fn();
const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: targetEmployeeId }),
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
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

const fetchMock = vi.fn();

const ADMIN_USER: AuthUser = {
  id: "01907d72-b7b5-7798-8cd3-4927b233a0c2",
  employeeId: "EMP001",
  lastName: "大村",
  firstName: "悠太",
  role: "ADMIN",
};

const EMPLOYEE_USER: AuthUser = {
  id: "01907d72-f12a-7abc-bcde-1234567890ab",
  employeeId: "EMP002",
  lastName: "青木",
  firstName: "大隼",
  role: "EMPLOYEE",
};

const TARGET_ID = EMPLOYEE_USER.id;
const DEPT_DEV_ID = "01907d72-0001-7000-8000-000000000001";
const DEPT_SALES_ID = "01907d72-0001-7000-8000-000000000009";
const LOC_ID = "01907d72-0002-7000-8000-000000000002";
const POS_ID = "01907d72-0003-7000-8000-000000000003";
const SEAT_OWN_ID = "01907d72-0004-7000-8000-000000000004";
const SEAT_FREE_ID = "01907d72-0004-7000-8000-000000000005";
const SEAT_OTHER_ID = "01907d72-0004-7000-8000-000000000006";
const PROJ_ID = "01907d72-0008-7000-8000-000000000008";

const INITIAL_DETAIL: EmployeeDetail = {
  id: TARGET_ID,
  employeeId: "EMP002",
  lastName: "青木",
  firstName: "大隼",
  email: "hiroto.aoki@example.com",
  department: "技術開発部",
  location: "技術センター",
  position: "エンジニア",
  photoUrl: "/uploads/employees/01907d72-f12a-7abc-bcde-1234567890ab.png",
  skills: [],
  credentials: [],
  experiences: [],
  projects: [{ name: "社内ポータル刷新", startDate: "2025-04-01", endDate: null }],
  selfPR: "初期の自己PR",
  hobbyInfo: "釣り",
  seat: {
    id: SEAT_OWN_ID,
    locationId: LOC_ID,
    seatCode: "A-13",
    floor: "3F",
    x: 35,
    y: 20,
  },
};

const INITIAL_ADMIN_DETAIL: AdminEmployeeDetail = {
  id: TARGET_ID,
  loginId: "EMP002",
  lastName: "青木",
  firstName: "大隼",
  email: "hiroto.aoki@example.com",
  role: "EMPLOYEE",
  departmentId: DEPT_DEV_ID,
  locationId: LOC_ID,
  positionId: POS_ID,
  seatId: SEAT_OWN_ID,
  photoUrl: "/uploads/employees/01907d72-f12a-7abc-bcde-1234567890ab.png",
  selfPR: "初期の自己PR",
  hobbyInfo: "釣り",
  skills: [],
  credentials: [],
  experiences: [],
  projects: [{ projectId: PROJ_ID, startDate: "2025-04-01", endDate: null }],
};

function SignedIn({ user, children }: { user: AuthUser; children: ReactNode }) {
  const { signIn } = useAuth();
  useEffect(() => {
    signIn(user);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <>{children}</>;
}

function renderDetailPage(user: AuthUser, employeeId = TARGET_ID) {
  targetEmployeeId = employeeId;
  return render(
    <AuthProvider>
      <SignedIn user={user}>
        <EmployeeDetailPage />
      </SignedIn>
    </AuthProvider>
  );
}

interface MockServerOptions {
  detail?: EmployeeDetail;
  adminDetail?: AdminEmployeeDetail;
  onUpdate?: (body: FormData) => Response;
}

function setupMockFetch(options: MockServerOptions = {}) {
  let currentDetail = options.detail ?? INITIAL_DETAIL;
  const adminDetail = options.adminDetail ?? INITIAL_ADMIN_DETAIL;

  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const json = (data: unknown, status = 200) =>
      Promise.resolve(
        new Response(JSON.stringify(data), {
          status,
          headers: { "Content-Type": "application/json" },
        })
      );

    if (
      url.endsWith(`/api/v1/employees/${targetEmployeeId}`) &&
      (!init?.method || init.method === "GET")
    ) {
      return json(currentDetail);
    }
    if (
      url.endsWith(`/api/v1/admin/employees/${targetEmployeeId}`) &&
      (!init?.method || init.method === "GET")
    ) {
      return json(adminDetail);
    }
    if (url.endsWith(`/api/v1/admin/employees/${targetEmployeeId}`) && init?.method === "PUT") {
      if (options.onUpdate) {
        const res = options.onUpdate(init.body as FormData);
        if (res.ok) {
          currentDetail = {
            ...currentDetail,
            lastName: String((init.body as FormData).get("lastName") ?? currentDetail.lastName),
            firstName: String((init.body as FormData).get("firstName") ?? currentDetail.firstName),
            department:
              (init.body as FormData).get("departmentId") === DEPT_SALES_ID
                ? "営業部"
                : currentDetail.department,
            hobbyInfo: String((init.body as FormData).get("hobbyInfo") ?? ""),
            selfPR: String((init.body as FormData).get("selfPR") ?? ""),
          };
        }
        return Promise.resolve(res);
      }
      return json({ success: true, id: targetEmployeeId, message: "社員情報を更新しました。" });
    }
    if (url.endsWith("/api/v1/departments")) {
      return json([
        { id: DEPT_DEV_ID, name: "技術開発部" },
        { id: DEPT_SALES_ID, name: "営業部" },
      ]);
    }
    if (url.endsWith("/api/v1/locations")) return json([{ id: LOC_ID, name: "技術センター" }]);
    if (url.endsWith("/api/v1/positions")) return json([{ id: POS_ID, name: "エンジニア" }]);
    if (url.endsWith("/api/v1/skills")) return json([]);
    if (url.endsWith("/api/v1/credentials")) return json([]);
    if (url.endsWith("/api/v1/experiences")) return json([]);
    if (url.endsWith("/api/v1/projects")) return json([{ id: PROJ_ID, name: "社内ポータル刷新" }]);
    if (url.endsWith("/api/v1/seats")) {
      return json([
        {
          id: SEAT_OWN_ID,
          locationId: LOC_ID,
          floor: "3F",
          seatCode: "A-13",
          x: 35,
          y: 20,
          employee: { id: TARGET_ID, employeeId: "EMP002", lastName: "青木", firstName: "大隼" },
        },
        {
          id: SEAT_FREE_ID,
          locationId: LOC_ID,
          floor: "3F",
          seatCode: "B-01",
          x: 60,
          y: 45,
          employee: null,
        },
        {
          id: SEAT_OTHER_ID,
          locationId: LOC_ID,
          floor: "3F",
          seatCode: "A-12",
          x: 25,
          y: 20,
          employee: {
            id: ADMIN_USER.id,
            employeeId: "EMP001",
            lastName: "大村",
            firstName: "悠太",
          },
        },
      ]);
    }
    return json({ success: false, error: "NOT_FOUND", message: "not found" }, 404);
  });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  setupMockFetch();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  pushMock.mockReset();
  replaceMock.mockReset();
});

describe("社員詳細画面での編集ボタン表示制御", () => {
  it("管理者(ADMIN)は他社員の詳細画面で「社員情報を編集」ボタンが表示される", async () => {
    renderDetailPage(ADMIN_USER, TARGET_ID);

    const buttons = await screen.findAllByRole("button", { name: "社員情報を編集" });
    expect(buttons.length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "プロフィールを編集" })).toBeNull();
  });

  it("一般社員(EMPLOYEE)は他社員の詳細画面に編集ボタンが表示されない", async () => {
    setupMockFetch({
      detail: { ...INITIAL_DETAIL, id: ADMIN_USER.id, employeeId: "EMP001" },
    });
    renderDetailPage(EMPLOYEE_USER, ADMIN_USER.id);

    await screen.findAllByText("EMP001");
    expect(screen.queryByRole("button", { name: "社員情報を編集" })).toBeNull();
    expect(screen.queryByRole("button", { name: "プロフィールを編集" })).toBeNull();
  });

  it("一般社員(EMPLOYEE)は自身の詳細画面では「プロフィールを編集」のみ表示される", async () => {
    renderDetailPage(EMPLOYEE_USER, EMPLOYEE_USER.id);

    const buttons = await screen.findAllByRole("button", { name: "プロフィールを編集" });
    expect(buttons.length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "社員情報を編集" })).toBeNull();
  });
});

describe("管理者による社員詳細画面でのインライン編集", () => {
  it("編集モード切替時に既存値（ロール・所属・自分の座席含む）が初期表示され、更新後に詳細表示へ戻って反映される", async () => {
    let submittedForm: FormData | null = null;
    setupMockFetch({
      onUpdate: (form) => {
        submittedForm = form;
        return new Response(
          JSON.stringify({ success: true, id: TARGET_ID, message: "社員情報を更新しました。" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    const user = userEvent.setup();
    renderDetailPage(ADMIN_USER, TARGET_ID);

    const editButtons = await screen.findAllByRole("button", { name: "社員情報を編集" });
    await user.click(editButtons[0]);

    // 編集フォームが表示され、マスタ選択肢が読み込まれるのを待つ
    await screen.findByRole("option", { name: "営業部" });

    // 社員IDは読み取り専用表示、初期パスワード欄は存在しない
    expect(screen.getByText("EMP002")).toBeTruthy();
    expect(screen.queryByLabelText(/^社員ID/)).toBeNull();
    expect(screen.queryByLabelText(/^初期パスワード/)).toBeNull();

    // 現在の座席(A-13)と空き座席(B-01)は選択肢にあり、他社員の座席(A-12)は除外される
    expect(screen.getByRole("option", { name: /A-13/ })).toBeTruthy();
    expect(screen.getByRole("option", { name: /B-01/ })).toBeTruthy();
    expect(screen.queryByRole("option", { name: /A-12/ })).toBeNull();

    // 初期値がセットされている
    expect((screen.getByLabelText(/^姓/) as HTMLInputElement).value).toBe("青木");
    expect((screen.getByLabelText("一般社員") as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText(/^座席/) as HTMLSelectElement).value).toBe(SEAT_OWN_ID);

    // 編集して保存
    await user.clear(screen.getByLabelText(/^姓/));
    await user.type(screen.getByLabelText(/^姓/), "鈴木");
    await user.selectOptions(screen.getByLabelText(/^部署/), DEPT_SALES_ID);
    await user.selectOptions(screen.getByLabelText(/^座席/), SEAT_FREE_ID);
    await user.click(screen.getByLabelText("管理者"));
    await user.click(screen.getByRole("button", { name: "写真を削除" }));

    await user.click(screen.getByRole("button", { name: "保存する" }));

    await waitFor(() => {
      expect(screen.getByText("社員情報を更新しました。")).toBeTruthy();
    });

    // 詳細表示に戻り、更新後の氏名が表示される
    expect(screen.getAllByText("鈴木 大隼").length).toBeGreaterThan(0);

    expect(submittedForm).not.toBeNull();
    expect(submittedForm!.get("lastName")).toBe("鈴木");
    expect(submittedForm!.get("firstName")).toBe("大隼");
    expect(submittedForm!.get("role")).toBe("ADMIN");
    expect(submittedForm!.get("departmentId")).toBe(DEPT_SALES_ID);
    expect(submittedForm!.get("seatId")).toBe(SEAT_FREE_ID);
    expect(submittedForm!.get("photoUrl")).toBe("");
    expect(submittedForm!.has("loginId")).toBe(false);
    expect(submittedForm!.has("password")).toBe(false);
  });

  it("API が 409 重複エラーを返した場合、エラーメッセージを表示し編集フォームに留まる", async () => {
    setupMockFetch({
      onUpdate: () =>
        new Response(
          JSON.stringify({
            success: false,
            error: "CONFLICT",
            message: "指定されたメールアドレスは既に使用されています。",
          }),
          { status: 409, headers: { "Content-Type": "application/json" } }
        ),
    });

    const user = userEvent.setup();
    renderDetailPage(ADMIN_USER, TARGET_ID);

    const editButtons = await screen.findAllByRole("button", { name: "社員情報を編集" });
    await user.click(editButtons[0]);

    await screen.findByRole("button", { name: "保存する" });
    await user.click(screen.getByRole("button", { name: "保存する" }));

    expect(
      await screen.findByText("指定されたメールアドレスは既に使用されています。")
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "保存する" })).toBeTruthy();
  });

  it("キャンセルボタンを押すと API を呼ばずに詳細表示へ戻る", async () => {
    const user = userEvent.setup();
    renderDetailPage(ADMIN_USER, TARGET_ID);

    const editButtons = await screen.findAllByRole("button", { name: "社員情報を編集" });
    await user.click(editButtons[0]);

    await screen.findByRole("button", { name: "キャンセル" });
    await user.click(screen.getByRole("button", { name: "キャンセル" }));

    expect(await screen.findAllByRole("button", { name: "社員情報を編集" })).toBeTruthy();
    const putCalls = fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url).endsWith(`/api/v1/admin/employees/${TARGET_ID}`) && init?.method === "PUT"
    );
    expect(putCalls).toHaveLength(0);
  });
});
