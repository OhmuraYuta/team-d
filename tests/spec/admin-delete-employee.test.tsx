// @vitest-environment jsdom
/**
 * 仕様: AI_SPECIFICATION.md 2「ロールと権限」, 4.4「DELETE /admin/employees/:id」, 5.3「社員詳細画面」
 *       docs/openapi.yaml DELETE /admin/employees/{id}
 */
import { useEffect, type ReactNode } from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import EmployeeDetailPage from "@/app/(app)/employees/[id]/page";
import { consumeHomeStatusMessage, rememberHomeQuery } from "@/components/employee-search";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import type { AuthUser, EmployeeDetail } from "@/lib/types";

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

const TARGET_DETAIL: EmployeeDetail = {
  id: TARGET_ID,
  employeeId: "EMP002",
  lastName: "青木",
  firstName: "大隼",
  email: "hiroto.aoki@example.com",
  department: "技術開発部",
  location: "技術センター",
  position: "エンジニア",
  photoUrl: null,
  skills: [],
  credentials: [],
  experiences: [],
  projects: [],
  selfPR: "自己PR",
  hobbyInfo: "釣り",
  seat: null,
};

const ADMIN_DETAIL: EmployeeDetail = {
  ...TARGET_DETAIL,
  id: ADMIN_USER.id,
  employeeId: "EMP001",
  lastName: "大村",
  firstName: "悠太",
  email: "yuta.ohmura@example.com",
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
  onDelete?: () => Response;
}

function setupMockFetch(options: MockServerOptions = {}) {
  const detail = options.detail ?? TARGET_DETAIL;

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
      return json(detail);
    }
    if (url.endsWith(`/api/v1/admin/employees/${targetEmployeeId}`) && init?.method === "DELETE") {
      if (options.onDelete) {
        return Promise.resolve(options.onDelete());
      }
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return json({ success: false, error: "NOT_FOUND", message: "not found" }, 404);
  });
}

beforeEach(() => {
  sessionStorage.clear();
  vi.stubGlobal("fetch", fetchMock);
  setupMockFetch();
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  pushMock.mockReset();
  replaceMock.mockReset();
});

describe("社員詳細画面での削除ボタン表示制御", () => {
  it("管理者(ADMIN)は他社員の詳細画面で「社員を削除」ボタンが表示される", async () => {
    renderDetailPage(ADMIN_USER, TARGET_ID);

    const buttons = await screen.findAllByRole("button", { name: "社員を削除" });
    expect(buttons.length).toBeGreaterThan(0);
  });

  it("管理者(ADMIN)は自身の詳細画面では「社員を削除」ボタンが表示されない", async () => {
    setupMockFetch({ detail: ADMIN_DETAIL });
    renderDetailPage(ADMIN_USER, ADMIN_USER.id);

    const editButtons = await screen.findAllByRole("button", { name: "社員情報を編集" });
    expect(editButtons.length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "社員を削除" })).toBeNull();
  });

  it("一般社員(EMPLOYEE)は他社員の詳細画面でも自身の詳細画面でも「社員を削除」ボタンが表示されない", async () => {
    setupMockFetch({ detail: ADMIN_DETAIL });
    renderDetailPage(EMPLOYEE_USER, ADMIN_USER.id);

    await screen.findAllByText("EMP001");
    expect(screen.queryByRole("button", { name: "社員を削除" })).toBeNull();

    cleanup();
    setupMockFetch({ detail: TARGET_DETAIL });
    renderDetailPage(EMPLOYEE_USER, EMPLOYEE_USER.id);

    await screen.findAllByText("EMP002");
    expect(screen.queryByRole("button", { name: "社員を削除" })).toBeNull();
  });
});

describe("管理者による社員詳細画面からの削除フロー", () => {
  it("確認ダイアログに対象社員情報が表示され、キャンセル時は DELETE API を呼ばずに閉じる", async () => {
    const user = userEvent.setup();
    renderDetailPage(ADMIN_USER, TARGET_ID);

    const deleteButtons = await screen.findAllByRole("button", { name: "社員を削除" });
    await user.click(deleteButtons[0]);

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "社員を削除しますか？" })).toBeTruthy();
    expect(within(dialog).getByText("青木 大隼")).toBeTruthy();
    expect(within(dialog).getByText("EMP002")).toBeTruthy();

    await user.click(within(dialog).getByRole("button", { name: "キャンセル" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    const deleteCalls = fetchMock.mock.calls.filter(([, init]) => init?.method === "DELETE");
    expect(deleteCalls).toHaveLength(0);
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it("「削除する」を押すと DELETE API を呼び、成功後にトップ画面へ遷移して完了メッセージを保存する", async () => {
    rememberHomeQuery("lastName=%E9%9D%92%E6%9C%A8");
    const user = userEvent.setup();
    renderDetailPage(ADMIN_USER, TARGET_ID);

    const deleteButtons = await screen.findAllByRole("button", { name: "社員を削除" });
    await user.click(deleteButtons[0]);

    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "削除する" }));

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/?lastName=%E9%9D%92%E6%9C%A8");
    });

    const deleteCalls = fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url).endsWith(`/api/v1/admin/employees/${TARGET_ID}`) && init?.method === "DELETE"
    );
    expect(deleteCalls).toHaveLength(1);
    expect(consumeHomeStatusMessage()).toBe("社員「青木 大隼（EMP002）」を削除しました。");
  });

  it("削除 API がエラーを返した場合、遷移せずダイアログ内にエラーメッセージを表示する", async () => {
    setupMockFetch({
      onDelete: () =>
        new Response(
          JSON.stringify({
            success: false,
            error: "NOT_FOUND",
            message: "指定された社員が見つかりません。",
          }),
          { status: 404, headers: { "Content-Type": "application/json" } }
        ),
    });

    const user = userEvent.setup();
    renderDetailPage(ADMIN_USER, TARGET_ID);

    const deleteButtons = await screen.findAllByRole("button", { name: "社員を削除" });
    await user.click(deleteButtons[0]);

    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "削除する" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toBe("指定された社員が見つかりません。");
    expect(replaceMock).not.toHaveBeenCalled();
    expect(consumeHomeStatusMessage()).toBeNull();
  });
});
