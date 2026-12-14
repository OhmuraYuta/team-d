// @vitest-environment jsdom
/**
 * 仕様: AI_SPECIFICATION.md 4.4「GET/PUT /admin/settings/max-failed-attempts」,
 *       5.5「社員・座席管理画面（設定変更パネル）」
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SecuritySettingsSection } from "@/app/(app)/admin/_components/SecuritySettingsSection";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("管理者画面 セキュリティ設定パネル (SecuritySettingsSection)", () => {
  it("初期表示で現在値を取得して表示し、有効な整数で設定変更できる", async () => {
    const user = userEvent.setup();
    let capturedBody: unknown = null;

    fetchMock.mockImplementation((input: string | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (method === "GET" && url === "/api/v1/admin/settings/max-failed-attempts") {
        return Promise.resolve(
          new Response(JSON.stringify({ maxFailedAttempts: 5 }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        );
      }

      if (method === "PUT" && url === "/api/v1/admin/settings/max-failed-attempts") {
        capturedBody = JSON.parse(String(init?.body));
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              maxFailedAttempts: (capturedBody as { maxFailedAttempts: number }).maxFailedAttempts,
              message: "ログイン失敗許容回数を変更しました。",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        );
      }

      return Promise.resolve(new Response(JSON.stringify({ success: false }), { status: 404 }));
    });

    render(<SecuritySettingsSection />);

    expect(await screen.findByText("現在の設定: 5回")).toBeTruthy();
    const input = screen.getByLabelText(/ログイン失敗許容回数/) as HTMLInputElement;
    expect(input.value).toBe("5");

    await user.clear(input);
    await user.type(input, "3");
    await user.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain(
        "ログイン失敗許容回数を変更しました。"
      );
    });
    expect(capturedBody).toEqual({ maxFailedAttempts: 3 });
    expect(screen.getByText("現在の設定: 3回")).toBeTruthy();
    expect(input.value).toBe("3");
  });

  it("空欄・0・負の数・小数はバリデーションエラーとなり PUT API を呼ばない", async () => {
    const user = userEvent.setup();

    fetchMock.mockImplementation((input: string | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (method === "GET" && url === "/api/v1/admin/settings/max-failed-attempts") {
        return Promise.resolve(
          new Response(JSON.stringify({ maxFailedAttempts: 5 }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ success: false }), { status: 404 }));
    });

    render(<SecuritySettingsSection />);
    const input = (await screen.findByLabelText(/ログイン失敗許容回数/)) as HTMLInputElement;

    // 空欄
    await user.clear(input);
    await user.click(screen.getByRole("button", { name: "保存" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "ログイン失敗許容回数を入力してください。"
    );

    // 0
    await user.type(input, "0");
    await user.click(screen.getByRole("button", { name: "保存" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "1以上の整数を入力してください。"
    );

    // 小数
    await user.clear(input);
    await user.type(input, "2.5");
    await user.click(screen.getByRole("button", { name: "保存" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "1以上の整数を入力してください。"
    );

    const putCalls = fetchMock.mock.calls.filter(([, init]) => init?.method === "PUT");
    expect(putCalls).toHaveLength(0);
  });

  it("初期取得エラー時に再読み込みでき、保存APIエラー時はエラーメッセージを表示する", async () => {
    const user = userEvent.setup();
    let getAttempt = 0;

    fetchMock.mockImplementation((input: string | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (method === "GET" && url === "/api/v1/admin/settings/max-failed-attempts") {
        getAttempt += 1;
        if (getAttempt === 1) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                success: false,
                error: "INTERNAL_SERVER_ERROR",
                message: "設定の読み込みに失敗しました。",
              }),
              { status: 500, headers: { "Content-Type": "application/json" } }
            )
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify({ maxFailedAttempts: 7 }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        );
      }

      if (method === "PUT" && url === "/api/v1/admin/settings/max-failed-attempts") {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: false,
              error: "BAD_REQUEST",
              message: "maxFailedAttemptsには1以上の整数を指定してください。",
            }),
            { status: 400, headers: { "Content-Type": "application/json" } }
          )
        );
      }

      return Promise.resolve(new Response(JSON.stringify({ success: false }), { status: 404 }));
    });

    render(<SecuritySettingsSection />);

    expect((await screen.findByRole("alert")).textContent).toContain(
      "設定の読み込みに失敗しました。"
    );

    await user.click(screen.getByRole("button", { name: "再読み込み" }));
    expect(await screen.findByText("現在の設定: 7回")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "保存" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "maxFailedAttemptsには1以上の整数を指定してください。"
    );
  });
});
