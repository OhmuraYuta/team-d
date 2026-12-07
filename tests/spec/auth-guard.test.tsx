// @vitest-environment jsdom
/**
 * 仕様: AI_SPECIFICATION.md 4.1「GET /auth/me」, 6.1「セッション管理とセキュリティ」
 * URL直アクセス・リロード時に /api/v1/auth/me でセッションを復元し、
 * 有効なセッションがあれば画面をそのまま描画し、未認証/ロック時のみ /login へ遷移する。
 */
import { useState } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthGuard } from "@/components/layout/AuthGuard";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import type { AuthUser } from "@/lib/types";

const replaceMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: replaceMock }),
}));

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  replaceMock.mockReset();
});

const SAMPLE_USER: AuthUser = {
  id: "01907d72-b7b5-7798-8cd3-4927b233a0c2",
  employeeId: "EMP001",
  lastName: "大村",
  firstName: "悠太",
  role: "ADMIN",
};

function respond(status: number, body: unknown) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

describe("[4.1][6.1] AuthGuard によるセッション復元とリダイレクト", () => {
  it("セッション有効時（GET /auth/me が 200）はリダイレクトせず保護された画面を描画する", async () => {
    respond(200, { success: true, user: SAMPLE_USER });

    render(
      <AuthProvider>
        <AuthGuard>
          <div>保護された画面</div>
        </AuthGuard>
      </AuthProvider>
    );

    expect(await screen.findByText("保護された画面")).toBeTruthy();
    expect(replaceMock).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/auth/me");
  });

  it("セッションなし時（GET /auth/me が 401）は中身を描画せず /login へリダイレクトする", async () => {
    respond(401, {
      success: false,
      error: "UNAUTHORIZED",
      message: "認証が必要です。ログインしてください。",
    });

    render(
      <AuthProvider>
        <AuthGuard>
          <div>保護された画面</div>
        </AuthGuard>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/login");
    });
    expect(screen.queryByText("保護された画面")).toBeNull();
  });

  it("アカウントロック時（GET /auth/me が 403）は中身を描画せず /login へリダイレクトする", async () => {
    respond(403, {
      success: false,
      error: "ACCOUNT_LOCKED",
      message: "アカウントがロックされています。管理者に問い合わせてください。",
    });

    render(
      <AuthProvider>
        <AuthGuard>
          <div>保護された画面</div>
        </AuthGuard>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/login");
    });
    expect(screen.queryByText("保護された画面")).toBeNull();
  });

  it("signIn 済みの状態で AuthGuard に入った場合は /auth/me を呼ばず即座に保護された画面を描画する", async () => {
    function FlowHarness() {
      const { signIn } = useAuth();
      const [enteredApp, setEnteredApp] = useState(false);

      if (!enteredApp) {
        return (
          <button
            type="button"
            onClick={() => {
              signIn(SAMPLE_USER);
              setEnteredApp(true);
            }}
          >
            ログインして遷移
          </button>
        );
      }

      return (
        <AuthGuard>
          <div>保護された画面</div>
        </AuthGuard>
      );
    }

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <FlowHarness />
      </AuthProvider>
    );

    await user.click(screen.getByRole("button", { name: "ログインして遷移" }));

    expect(await screen.findByText("保護された画面")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(replaceMock).not.toHaveBeenCalled();
  });
});
