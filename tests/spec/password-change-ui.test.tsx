// @vitest-environment jsdom
/**
 * 仕様: AI_SPECIFICATION.md 2「ロールと権限」, 4.1「PUT /auth/password」,
 *       4.4「PUT /admin/users/:id/password」, 5.3「社員詳細画面」
 */
import { useEffect, type ReactNode } from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import EmployeeDetailPage from "@/app/(app)/employees/[id]/page";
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

const OTHER_EMPLOYEE_DETAIL: EmployeeDetail = {
  id: EMPLOYEE_USER.id,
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
  ...OTHER_EMPLOYEE_DETAIL,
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

function renderDetailPage(user: AuthUser, employeeId: string) {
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
  onSelfChange?: (body: unknown) => Response;
  onAdminChange?: (targetId: string, body: unknown) => Response;
}

function setupMockFetch(options: MockServerOptions = {}) {
  const detail =
    options.detail ?? (targetEmployeeId === ADMIN_USER.id ? ADMIN_DETAIL : OTHER_EMPLOYEE_DETAIL);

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

    if (url.endsWith("/api/v1/auth/password") && init?.method === "PUT") {
      const parsed = init.body ? JSON.parse(String(init.body)) : null;
      if (options.onSelfChange) {
        return Promise.resolve(options.onSelfChange(parsed));
      }
      return json({ success: true, message: "パスワードを変更しました。" });
    }

    const adminMatch = url.match(/\/api\/v1\/admin\/users\/([^/]+)\/password$/);
    if (adminMatch && init?.method === "PUT") {
      const parsed = init.body ? JSON.parse(String(init.body)) : null;
      if (options.onAdminChange) {
        return Promise.resolve(options.onAdminChange(adminMatch[1], parsed));
      }
      return json({ success: true, message: "パスワードを変更しました。" });
    }

    return json({ success: false, error: "NOT_FOUND", message: "not found" }, 404);
  });
}

beforeEach(() => {
  sessionStorage.clear();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  pushMock.mockReset();
  replaceMock.mockReset();
});

describe("社員詳細画面のパスワード変更ボタン表示制御", () => {
  it("一般社員(EMPLOYEE)は自身の詳細画面でのみ「パスワードを変更」ボタンが表示される", async () => {
    targetEmployeeId = EMPLOYEE_USER.id;
    setupMockFetch({ detail: OTHER_EMPLOYEE_DETAIL });
    renderDetailPage(EMPLOYEE_USER, EMPLOYEE_USER.id);

    const buttons = await screen.findAllByRole("button", { name: "パスワードを変更" });
    expect(buttons.length).toBeGreaterThan(0);
  });

  it("一般社員(EMPLOYEE)は他社員の詳細画面では「パスワードを変更」ボタンが表示されない", async () => {
    targetEmployeeId = ADMIN_USER.id;
    setupMockFetch({ detail: ADMIN_DETAIL });
    renderDetailPage(EMPLOYEE_USER, ADMIN_USER.id);

    await screen.findAllByText("大村 悠太");
    expect(screen.queryByRole("button", { name: "パスワードを変更" })).toBeNull();
  });

  it("管理者(ADMIN)は他社員および自身の詳細画面のいずれでも「パスワードを変更」ボタンが表示される", async () => {
    targetEmployeeId = EMPLOYEE_USER.id;
    setupMockFetch({ detail: OTHER_EMPLOYEE_DETAIL });
    const { unmount } = renderDetailPage(ADMIN_USER, EMPLOYEE_USER.id);
    expect(
      (await screen.findAllByRole("button", { name: "パスワードを変更" })).length
    ).toBeGreaterThan(0);
    unmount();

    targetEmployeeId = ADMIN_USER.id;
    setupMockFetch({ detail: ADMIN_DETAIL });
    renderDetailPage(ADMIN_USER, ADMIN_USER.id);
    expect(
      (await screen.findAllByRole("button", { name: "パスワードを変更" })).length
    ).toBeGreaterThan(0);
  });
});

describe("一般社員による自身のパスワード変更フロー", () => {
  it("現在のパスワード・新しいパスワード・確認用を入力して PUT /auth/password を呼び出し、完了メッセージを表示する", async () => {
    const user = userEvent.setup();
    let capturedBody: unknown = null;

    targetEmployeeId = EMPLOYEE_USER.id;
    setupMockFetch({
      detail: OTHER_EMPLOYEE_DETAIL,
      onSelfChange: (body) => {
        capturedBody = body;
        return new Response(
          JSON.stringify({ success: true, message: "パスワードを変更しました。" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    renderDetailPage(EMPLOYEE_USER, EMPLOYEE_USER.id);

    const [openButton] = await screen.findAllByRole("button", { name: "パスワードを変更" });
    await user.click(openButton);

    const dialog = screen.getByRole("dialog");
    const scoped = within(dialog);

    await user.type(scoped.getByLabelText("現在のパスワード"), "CurrentPass123");
    await user.type(scoped.getByLabelText("新しいパスワード"), "NewPassword456");
    await user.type(scoped.getByLabelText("新しいパスワード（確認）"), "NewPassword456");
    await user.click(scoped.getByRole("button", { name: "変更する" }));

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("パスワードを変更しました。");
    });
    expect(capturedBody).toEqual({
      currentPassword: "CurrentPass123",
      newPassword: "NewPassword456",
    });
  });

  it("確認用パスワード不一致やAPIエラーをダイアログ内に表示する", async () => {
    const user = userEvent.setup();

    targetEmployeeId = EMPLOYEE_USER.id;
    setupMockFetch({
      detail: OTHER_EMPLOYEE_DETAIL,
      onSelfChange: () =>
        new Response(
          JSON.stringify({
            success: false,
            error: "INVALID_CURRENT_PASSWORD",
            message: "現在のパスワードが正しくありません。",
          }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        ),
    });

    renderDetailPage(EMPLOYEE_USER, EMPLOYEE_USER.id);
    const [openButton] = await screen.findAllByRole("button", { name: "パスワードを変更" });
    await user.click(openButton);

    const dialog = screen.getByRole("dialog");
    const scoped = within(dialog);

    // 確認不一致
    await user.type(scoped.getByLabelText("現在のパスワード"), "WrongPass123");
    await user.type(scoped.getByLabelText("新しいパスワード"), "NewPassword456");
    await user.type(scoped.getByLabelText("新しいパスワード（確認）"), "MismatchPass789");
    await user.click(scoped.getByRole("button", { name: "変更する" }));
    expect(scoped.getByText("新しいパスワードと確認用パスワードが一致しません。")).toBeTruthy();

    // 修正して送信 → APIエラー表示
    const confirmInput = scoped.getByLabelText("新しいパスワード（確認）");
    await user.clear(confirmInput);
    await user.type(confirmInput, "NewPassword456");
    await user.click(scoped.getByRole("button", { name: "変更する" }));

    await waitFor(() => {
      expect(scoped.getByRole("alert").textContent).toContain(
        "現在のパスワードが正しくありません。"
      );
    });
  });
});

describe("管理者による全ユーザーのパスワード変更フロー", () => {
  it("現在のパスワード欄を表示せず、PUT /admin/users/:id/password を呼び出して変更できる", async () => {
    const user = userEvent.setup();
    let capturedTargetId = "";
    let capturedBody: unknown = null;

    targetEmployeeId = EMPLOYEE_USER.id;
    setupMockFetch({
      detail: OTHER_EMPLOYEE_DETAIL,
      onAdminChange: (id, body) => {
        capturedTargetId = id;
        capturedBody = body;
        return new Response(
          JSON.stringify({ success: true, message: "パスワードを変更しました。" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    renderDetailPage(ADMIN_USER, EMPLOYEE_USER.id);
    const [openButton] = await screen.findAllByRole("button", { name: "パスワードを変更" });
    await user.click(openButton);

    const dialog = screen.getByRole("dialog");
    const scoped = within(dialog);

    expect(scoped.queryByLabelText("現在のパスワード")).toBeNull();
    expect(scoped.getByText(/青木 大隼（EMP002）/)).toBeTruthy();

    await user.type(scoped.getByLabelText("新しいパスワード"), "AdminSetPass789");
    await user.type(scoped.getByLabelText("新しいパスワード（確認）"), "AdminSetPass789");
    await user.click(scoped.getByRole("button", { name: "変更する" }));

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("パスワードを変更しました。");
    });
    expect(capturedTargetId).toBe(EMPLOYEE_USER.id);
    expect(capturedBody).toEqual({ newPassword: "AdminSetPass789" });
  });
});
