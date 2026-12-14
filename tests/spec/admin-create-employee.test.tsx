// @vitest-environment jsdom
/**
 * 仕様: Figma 575:4763「新規追加」ボタン / AI_SPECIFICATION.md 2「ロールと権限」, 4.4「POST /admin/employees」, 5.3「社員詳細画面」
 */
import { useEffect, type ReactNode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchResults } from "@/app/(app)/_components/SearchResults";
import EmployeeCreatePage from "@/app/(app)/employees/new/page";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import type { AuthUser, EmployeeSummary } from "@/lib/types";

const pushMock = vi.fn();
const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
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

const DEPT_ID = "01907d72-0001-7000-8000-000000000001";
const LOC_ID = "01907d72-0002-7000-8000-000000000002";
const POS_ID = "01907d72-0003-7000-8000-000000000003";
const SEAT_FREE_ID = "01907d72-0004-7000-8000-000000000004";
const SEAT_USED_ID = "01907d72-0004-7000-8000-000000000005";
const PROJ_ID = "01907d72-0008-7000-8000-000000000008";
const CREATED_ID = "01907d72-9999-7000-8000-000000000099";

const SAMPLE_EMPLOYEES: EmployeeSummary[] = [
  {
    id: ADMIN_USER.id,
    employeeId: "EMP001",
    lastName: "大村",
    firstName: "悠太",
    department: "技術開発部",
    location: "技術センター",
    position: "チーフエンジニア",
    email: "yuta.ohmura@example.com",
    photoUrl: null,
    skills: ["React"],
    credentials: ["応用情報技術者"],
  },
];

function SignedIn({ user, children }: { user: AuthUser; children: ReactNode }) {
  const { signIn } = useAuth();
  useEffect(() => {
    signIn(user);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <>{children}</>;
}

function renderWithUser(user: AuthUser, ui: ReactNode) {
  return render(
    <AuthProvider>
      <SignedIn user={user}>{ui}</SignedIn>
    </AuthProvider>
  );
}

function mockMasterResponses(onCreate?: (body: FormData | string | null | undefined) => Response) {
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const json = (data: unknown, status = 200) =>
      Promise.resolve(
        new Response(JSON.stringify(data), {
          status,
          headers: { "Content-Type": "application/json" },
        })
      );

    if (url.endsWith("/api/v1/departments")) return json([{ id: DEPT_ID, name: "技術開発部" }]);
    if (url.endsWith("/api/v1/locations")) return json([{ id: LOC_ID, name: "技術センター" }]);
    if (url.endsWith("/api/v1/positions")) return json([{ id: POS_ID, name: "エンジニア" }]);
    if (url.endsWith("/api/v1/skills")) return json([]);
    if (url.endsWith("/api/v1/credentials")) return json([]);
    if (url.endsWith("/api/v1/experiences")) return json([]);
    if (url.endsWith("/api/v1/projects")) return json([{ id: PROJ_ID, name: "社内ポータル刷新" }]);
    if (url.endsWith("/api/v1/seats")) {
      return json([
        {
          id: SEAT_FREE_ID,
          locationId: LOC_ID,
          floor: "3F",
          seatCode: "A-13",
          x: 35,
          y: 20,
          employee: null,
        },
        {
          id: SEAT_USED_ID,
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
    if (url.endsWith("/api/v1/admin/employees") && init?.method === "POST") {
      if (onCreate) return Promise.resolve(onCreate(init.body as FormData));
      return json({ success: true, id: CREATED_ID, message: "社員を登録しました。" }, 201);
    }
    return json({ success: false, error: "NOT_FOUND", message: "not found" }, 404);
  });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  mockMasterResponses();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  pushMock.mockReset();
  replaceMock.mockReset();
});

describe("検索結果ヘッダーの新規追加ボタン (SearchResults)", () => {
  it("管理者(ADMIN)でログイン中は /employees/new への「新規追加」リンクが表示される", async () => {
    renderWithUser(
      ADMIN_USER,
      <SearchResults
        results={SAMPLE_EMPLOYEES}
        totalCount={1}
        loading={false}
        page={1}
        perPage={10}
        onPageChange={() => {}}
        onPerPageChange={() => {}}
      />
    );

    const addLink = await screen.findByRole("link", { name: "新規追加" });
    expect(addLink.getAttribute("href")).toBe("/employees/new");
  });

  it("一般社員(EMPLOYEE)でログイン中は「新規追加」リンクが表示されない", async () => {
    renderWithUser(
      EMPLOYEE_USER,
      <SearchResults
        results={SAMPLE_EMPLOYEES}
        totalCount={1}
        loading={false}
        page={1}
        perPage={10}
        onPageChange={() => {}}
        onPerPageChange={() => {}}
      />
    );

    await screen.findByText("検索結果");
    expect(screen.queryByRole("link", { name: "新規追加" })).toBeNull();
  });
});

describe("社員新規登録画面 (/employees/new)", () => {
  it("一般社員(EMPLOYEE)の場合は登録フォームを表示せず権限エラーを案内する", async () => {
    renderWithUser(EMPLOYEE_USER, <EmployeeCreatePage />);

    expect(await screen.findByText("この操作は管理者権限が必要です。")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "登録する" })).toBeNull();
  });

  it("管理者(ADMIN)が必須項目・所属・空き座席・プロジェクトを入力して登録すると POST /api/v1/admin/employees 後に詳細画面へ遷移する", async () => {
    let submittedForm: FormData | null = null;
    mockMasterResponses((body) => {
      submittedForm = body instanceof FormData ? body : null;
      return new Response(
        JSON.stringify({ success: true, id: CREATED_ID, message: "社員を登録しました。" }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      );
    });

    const user = userEvent.setup();
    renderWithUser(ADMIN_USER, <EmployeeCreatePage />);

    // マスタの読み込みを待つ
    await screen.findByRole("option", { name: "技術開発部" });

    // 未割当座席(A-13)のみ選択肢に出て、割当済み座席(A-12)は出ないこと
    expect(screen.getByRole("option", { name: /A-13/ })).toBeTruthy();
    expect(screen.queryByRole("option", { name: /A-12/ })).toBeNull();

    await user.type(screen.getByLabelText(/^姓/), "佐藤");
    await user.type(screen.getByLabelText(/^名/), "花子");
    await user.type(screen.getByLabelText(/^社員ID/), "EMP100");
    await user.selectOptions(screen.getByLabelText(/^部署/), DEPT_ID);
    await user.selectOptions(screen.getByLabelText(/^役職/), POS_ID);
    await user.selectOptions(screen.getByLabelText(/^拠点/), LOC_ID);
    await user.type(screen.getByLabelText(/^趣味/), "読書");
    await user.selectOptions(screen.getByLabelText(/^座席/), SEAT_FREE_ID);
    await user.type(screen.getByLabelText(/^社内メール/), "hanako.sato@example.com");
    await user.type(screen.getByLabelText(/^初期パスワード/), "InitialPass123");
    await user.click(screen.getByLabelText("管理者"));

    // 過去プロジェクトを追加して日付を設定
    await user.selectOptions(screen.getByLabelText("プロジェクトを追加"), PROJ_ID);
    await user.click(screen.getByRole("button", { name: "追加" }));
    await user.type(screen.getByLabelText("開始日"), "2025-04-01");
    await user.type(screen.getByLabelText("終了日"), "2026-03-31");

    await user.type(screen.getByLabelText("自由記入（任意）"), "フロントエンドが得意です。");

    await user.click(screen.getByRole("button", { name: "登録する" }));

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith(`/employees/${CREATED_ID}`);
    });

    expect(submittedForm).not.toBeNull();
    expect(submittedForm!.get("loginId")).toBe("EMP100");
    expect(submittedForm!.get("password")).toBe("InitialPass123");
    expect(submittedForm!.get("lastName")).toBe("佐藤");
    expect(submittedForm!.get("firstName")).toBe("花子");
    expect(submittedForm!.get("email")).toBe("hanako.sato@example.com");
    expect(submittedForm!.get("role")).toBe("ADMIN");
    expect(submittedForm!.get("departmentId")).toBe(DEPT_ID);
    expect(submittedForm!.get("positionId")).toBe(POS_ID);
    expect(submittedForm!.get("locationId")).toBe(LOC_ID);
    expect(submittedForm!.get("seatId")).toBe(SEAT_FREE_ID);
    expect(submittedForm!.get("hobbyInfo")).toBe("読書");
    expect(submittedForm!.get("selfPR")).toBe("フロントエンドが得意です。");
    expect(JSON.parse(String(submittedForm!.get("projects")))).toEqual([
      { projectId: PROJ_ID, startDate: "2025-04-01", endDate: "2026-03-31" },
    ]);
  });

  it("必須項目が未入力のまま送信するとエラーを表示し、APIを呼び出さない", async () => {
    const user = userEvent.setup();
    renderWithUser(ADMIN_USER, <EmployeeCreatePage />);

    await screen.findByRole("button", { name: "登録する" });
    await user.click(screen.getByRole("button", { name: "登録する" }));

    expect(screen.getByText("姓を入力してください。")).toBeTruthy();
    expect(screen.getByText("名を入力してください。")).toBeTruthy();
    expect(screen.getByText("社員IDを入力してください。")).toBeTruthy();
    expect(screen.getByText("社内メールを入力してください。")).toBeTruthy();
    expect(screen.getByText("初期パスワードを入力してください。")).toBeTruthy();

    const postCalls = fetchMock.mock.calls.filter(
      ([url, init]) => String(url).endsWith("/api/v1/admin/employees") && init?.method === "POST"
    );
    expect(postCalls).toHaveLength(0);
  });

  it("初期パスワードが8文字未満・128文字超の場合はエラーを表示し、APIを呼び出さない", async () => {
    const user = userEvent.setup();
    renderWithUser(ADMIN_USER, <EmployeeCreatePage />);

    await screen.findByRole("button", { name: "登録する" });
    await user.type(screen.getByLabelText(/^姓/), "佐藤");
    await user.type(screen.getByLabelText(/^名/), "花子");
    await user.type(screen.getByLabelText(/^社員ID/), "EMP101");
    await user.type(screen.getByLabelText(/^社内メール/), "hanako101@example.com");

    const passwordInput = screen.getByLabelText(/^初期パスワード/);
    await user.type(passwordInput, "short77");
    await user.click(screen.getByRole("button", { name: "登録する" }));
    expect(screen.getByText("初期パスワードは8文字以上で入力してください。")).toBeTruthy();

    await user.clear(passwordInput);
    await user.type(passwordInput, "a".repeat(129));
    await user.click(screen.getByRole("button", { name: "登録する" }));
    expect(screen.getByText("初期パスワードは128文字以内で入力してください。")).toBeTruthy();

    const postCalls = fetchMock.mock.calls.filter(
      ([url, init]) => String(url).endsWith("/api/v1/admin/employees") && init?.method === "POST"
    );
    expect(postCalls).toHaveLength(0);
  });

  it("API が 409 重複エラーを返した場合、そのエラーメッセージを表示し遷移しない", async () => {
    mockMasterResponses(
      () =>
        new Response(
          JSON.stringify({
            success: false,
            error: "CONFLICT",
            message: "指定された社員ID(loginId)は既に使用されています。",
          }),
          { status: 409, headers: { "Content-Type": "application/json" } }
        )
    );

    const user = userEvent.setup();
    renderWithUser(ADMIN_USER, <EmployeeCreatePage />);

    await screen.findByRole("button", { name: "登録する" });
    await user.type(screen.getByLabelText(/^姓/), "佐藤");
    await user.type(screen.getByLabelText(/^名/), "花子");
    await user.type(screen.getByLabelText(/^社員ID/), "EMP001");
    await user.type(screen.getByLabelText(/^社内メール/), "hanako.sato@example.com");
    await user.type(screen.getByLabelText(/^初期パスワード/), "InitialPass123");

    await user.click(screen.getByRole("button", { name: "登録する" }));

    expect(
      await screen.findByText("指定された社員ID(loginId)は既に使用されています。")
    ).toBeTruthy();
    expect(pushMock).not.toHaveBeenCalled();
  });
});
