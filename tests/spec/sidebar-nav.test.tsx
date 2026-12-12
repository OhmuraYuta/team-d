// @vitest-environment jsdom
/**
 * 仕様: Figma 1105:184 サイドパネル / AI_SPECIFICATION.md 2「ロールと権限」, 4.1「POST /auth/logout」, 5.3「社員詳細画面」
 */
import { useEffect, type ReactNode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NavList } from "@/components/layout/NavList";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import type { AuthUser } from "@/lib/types";

let pathnameMock = "/";
const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => pathnameMock,
  useRouter: () => ({ push: vi.fn(), replace: replaceMock }),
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

function SignedInNav({ user, onNavigate }: { user: AuthUser; onNavigate?: () => void }) {
  const { signIn } = useAuth();

  useEffect(() => {
    signIn(user);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <NavList onNavigate={onNavigate} />;
}

function renderNav(user: AuthUser, onNavigate?: () => void) {
  return render(
    <AuthProvider>
      <SignedInNav user={user} onNavigate={onNavigate} />
    </AuthProvider>
  );
}

beforeEach(() => {
  pathnameMock = "/";
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify({ success: true, message: "ログアウトしました。" }), {
      status: 200,
    })
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  replaceMock.mockReset();
});

describe("サイドパネルナビゲーション (NavList)", () => {
  it("管理者(ADMIN)の場合、ホーム・フロアマップ・プロフィール・管理者メニューの順に表示され、ログアウトボタンがある", async () => {
    renderNav(ADMIN_USER);

    await screen.findByRole("link", { name: "プロフィール" });
    const links = screen.getAllByRole("link");
    expect(links.map((el) => el.textContent)).toEqual([
      "ホーム",
      "フロアマップ",
      "プロフィール",
      "管理者メニュー",
    ]);
    expect(links.map((el) => el.getAttribute("href"))).toEqual([
      "/",
      "/floor-map",
      `/employees/${ADMIN_USER.id}`,
      "/admin",
    ]);
    expect(screen.getByRole("button", { name: "ログアウト" })).toBeTruthy();
  });

  it("一般社員(EMPLOYEE)の場合、ホーム・フロアマップ・プロフィール・ログアウトが表示され、管理者メニューは表示されない", async () => {
    renderNav(EMPLOYEE_USER);

    await screen.findByRole("link", { name: "プロフィール" });
    const links = screen.getAllByRole("link");
    expect(links.map((el) => el.textContent)).toEqual(["ホーム", "フロアマップ", "プロフィール"]);
    expect(links.map((el) => el.getAttribute("href"))).toEqual([
      "/",
      "/floor-map",
      `/employees/${EMPLOYEE_USER.id}`,
    ]);
    expect(screen.queryByRole("link", { name: "管理者メニュー" })).toBeNull();
    expect(screen.getByRole("button", { name: "ログアウト" })).toBeTruthy();
  });

  it("自分のプロフィール画面(/employees/[自身のid])を表示しているときのみプロフィールリンクがアクティブになる", async () => {
    pathnameMock = `/employees/${EMPLOYEE_USER.id}`;
    renderNav(EMPLOYEE_USER);

    const profileLink = await screen.findByRole("link", { name: "プロフィール" });
    expect(profileLink.getAttribute("aria-current")).toBe("page");

    cleanup();

    pathnameMock = "/employees/01907d72-0000-7000-8000-000000000999";
    renderNav(EMPLOYEE_USER);

    const otherProfileLink = await screen.findByRole("link", { name: "プロフィール" });
    expect(otherProfileLink.getAttribute("aria-current")).toBeNull();
  });

  it("ログアウトボタンをクリックすると onNavigate・POST /api/v1/auth/logout が呼ばれ /login へ遷移する", async () => {
    const onNavigate = vi.fn();
    const user = userEvent.setup();
    renderNav(EMPLOYEE_USER, onNavigate);

    const logoutButton = await screen.findByRole("button", { name: "ログアウト" });
    await user.click(logoutButton);

    await waitFor(() => {
      expect(onNavigate).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledWith("/api/v1/auth/logout", {
        method: "POST",
        credentials: "include",
      });
      expect(replaceMock).toHaveBeenCalledWith("/login");
    });
  });
});
