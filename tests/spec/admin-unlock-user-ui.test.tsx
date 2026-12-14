// @vitest-environment jsdom
/**
 * 仕様: AI_SPECIFICATION.md 2「ロールと権限」, 4.4「POST /admin/users/:id/unlock」, 5.3「社員詳細画面」
 *       docs/openapi.yaml POST /admin/users/{id}/unlock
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

const LOCKED_TARGET_ID = "01907d72-f12a-7abc-bcde-999999999999";

const LOCKED_DETAIL: EmployeeDetail = {
  id: LOCKED_TARGET_ID,
  employeeId: "EMP005",
  lastName: "鈴木",
  firstName: "陽子",
  email: "yoko.suzuki@example.com",
  department: "人事部",
  location: "本社",
  position: "部長",
  photoUrl: null,
  skills: [],
  credentials: [],
  experiences: [],
  projects: [],
  selfPR: "人事制度の企画を担当しています。",
  hobbyInfo: "読書",
  seat: null,
  isLocked: true,
  failedAttempts: 5,
  lockedAt: "2026-06-29T09:00:00.000Z",
};

const UNLOCKED_DETAIL: EmployeeDetail = {
  ...LOCKED_DETAIL,
  isLocked: false,
  failedAttempts: 0,
  lockedAt: null,
};

function SignedIn({ user, children }: { user: AuthUser; children: ReactNode }) {
  const { signIn } = useAuth();
  useEffect(() => {
    signIn(user);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <>{children}</>;
}

function renderDetailPage(user: AuthUser, employeeId = LOCKED_TARGET_ID) {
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
  onUnlock?: () => Response;
}

function setupMockFetch(options: MockServerOptions = {}) {
  const detail = options.detail ?? LOCKED_DETAIL;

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
    if (url.endsWith(`/api/v1/admin/users/${targetEmployeeId}/unlock`) && init?.method === "POST") {
      if (options.onUnlock) {
        return Promise.resolve(options.onUnlock());
      }
      return json({ success: true, message: "アカウントロックを解除しました。" });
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

describe("社員詳細画面でのロック状態表示と解除ボタン制御", () => {
  it("管理者(ADMIN)がロック中の社員詳細を開くと、警告バナー・失敗回数・「ロック解除」ボタンが表示される", async () => {
    renderDetailPage(ADMIN_USER, LOCKED_TARGET_ID);

    expect(await screen.findByText("このアカウントはロックされています。")).toBeTruthy();
    expect(screen.getByText(/ログイン失敗回数: 5回/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "ロック解除" })).toBeTruthy();
    expect(screen.getAllByText("ロック中").length).toBeGreaterThan(0);
  });

  it("管理者(ADMIN)が未ロックの社員詳細を開くと、「ロック解除」ボタンは表示されない", async () => {
    setupMockFetch({ detail: UNLOCKED_DETAIL });
    renderDetailPage(ADMIN_USER, LOCKED_TARGET_ID);

    await screen.findAllByText("EMP005");
    expect(screen.queryByRole("button", { name: "ロック解除" })).toBeNull();
    expect(screen.queryByText("このアカウントはロックされています。")).toBeNull();
  });

  it("一般社員(EMPLOYEE)が社員詳細を開くと、ロック解除UIは一切表示されない", async () => {
    renderDetailPage(EMPLOYEE_USER, LOCKED_TARGET_ID);

    await screen.findAllByText("EMP005");
    expect(screen.queryByRole("button", { name: "ロック解除" })).toBeNull();
    expect(screen.queryByText("このアカウントはロックされています。")).toBeNull();
  });
});

describe("管理者による社員詳細画面からのアカウントロック解除フロー", () => {
  it("確認ダイアログに対象社員情報が表示され、キャンセル時は unlock API を呼ばずに閉じる", async () => {
    const user = userEvent.setup();
    renderDetailPage(ADMIN_USER, LOCKED_TARGET_ID);

    const unlockButton = await screen.findByRole("button", { name: "ロック解除" });
    await user.click(unlockButton);

    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "アカウントロックを解除しますか？" })
    ).toBeTruthy();
    expect(within(dialog).getByText("鈴木 陽子")).toBeTruthy();
    expect(within(dialog).getByText("EMP005")).toBeTruthy();

    await user.click(within(dialog).getByRole("button", { name: "キャンセル" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    const unlockCalls = fetchMock.mock.calls.filter(([url]) => String(url).includes("/unlock"));
    expect(unlockCalls).toHaveLength(0);
  });

  it("「ロックを解除する」を押すと POST /admin/users/:id/unlock を呼び出し、成功後にロック表示が消えて完了メッセージが表示される", async () => {
    const user = userEvent.setup();
    renderDetailPage(ADMIN_USER, LOCKED_TARGET_ID);

    const unlockButton = await screen.findByRole("button", { name: "ロック解除" });
    await user.click(unlockButton);

    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "ロックを解除する" }));

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("アカウントロックを解除しました。");
    });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "ロック解除" })).toBeNull();
    expect(screen.queryByText("このアカウントはロックされています。")).toBeNull();

    const unlockCalls = fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url).endsWith(`/api/v1/admin/users/${LOCKED_TARGET_ID}/unlock`) &&
        init?.method === "POST"
    );
    expect(unlockCalls).toHaveLength(1);
  });

  it("unlock API がエラーを返した場合、ダイアログ内にエラーを表示しロック状態を維持する", async () => {
    setupMockFetch({
      onUnlock: () =>
        new Response(
          JSON.stringify({
            success: false,
            error: "INTERNAL_SERVER_ERROR",
            message: "サーバー内部エラーが発生しました。",
          }),
          { status: 500, headers: { "Content-Type": "application/json" } }
        ),
    });

    const user = userEvent.setup();
    renderDetailPage(ADMIN_USER, LOCKED_TARGET_ID);

    await user.click(await screen.findByRole("button", { name: "ロック解除" }));

    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "ロックを解除する" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toBe("サーバー内部エラーが発生しました。");
    expect(screen.getByText("このアカウントはロックされています。")).toBeTruthy();
  });
});
