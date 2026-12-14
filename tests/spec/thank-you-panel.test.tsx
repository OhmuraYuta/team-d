// @vitest-environment jsdom
/**
 * 仕様: AI_SPECIFICATION.md 5.3「社員詳細画面（ありがとうを伝える送信フォーム）」, 4.3「POST /messages」
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThankYouPanel } from "@/app/(app)/employees/_components/ThankYouPanel";
import type { AuthUser } from "@/lib/types";

const SENDER_ID = "01907d72-b7b5-7798-8cd3-4927b233a0c2";
const RECEIVER_ID = "01907d72-f12a-7abc-bcde-1234567890ab";

const mockUser: AuthUser = {
  id: SENDER_ID,
  employeeId: "EMP001",
  lastName: "大村",
  firstName: "悠太",
  role: "EMPLOYEE",
};

vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({
    user: mockUser,
    isReady: true,
    restoreSession: vi.fn(),
    signIn: vi.fn(),
    signOut: vi.fn(),
  }),
}));

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("[5.3] ThankYouPanel（「ありがとうを伝える」送信フォーム）", () => {
  it("テキストエリアを描画し、改行を含むメッセージを送信できる", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ success: true, messageId: "01907d73-12ab-7cde-8901-abcdef012345" }),
        { status: 201 }
      )
    );

    render(<ThankYouPanel receiverId={RECEIVER_ID} />);
    const textarea = screen.getByLabelText("ありがとうメッセージ");
    expect(textarea.tagName).toBe("TEXTAREA");

    const user = userEvent.setup();
    await user.type(textarea, "1行目です{enter}2行目です");
    await user.click(screen.getByRole("button", { name: "送信" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/messages");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      receiverId: RECEIVER_ID,
      content: "1行目です\n2行目です",
    });
    expect(await screen.findByText(/1行目です/)).toBeTruthy();
  });

  it("自分自身宛てでは入力欄と送信ボタンが無効化される", () => {
    render(<ThankYouPanel receiverId={SENDER_ID} />);
    const textarea = screen.getByLabelText("ありがとうメッセージ") as HTMLTextAreaElement;
    const button = screen.getByRole("button", { name: "送信" }) as HTMLButtonElement;

    expect(textarea.disabled).toBe(true);
    expect(textarea.placeholder).toBe("自分には送信できません");
    expect(button.disabled).toBe(true);
  });

  it("前後空白を含めて trim() 後 500 文字以内なら送信でき、501 文字以上はエラー表示・送信不可", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ success: true, messageId: "01907d73-12ab-7cde-8901-abcdef012345" }),
        { status: 201 }
      )
    );

    render(<ThankYouPanel receiverId={RECEIVER_ID} />);
    const textarea = screen.getByLabelText("ありがとうメッセージ") as HTMLTextAreaElement;
    const button = screen.getByRole("button", { name: "送信" }) as HTMLButtonElement;

    // 501文字（超過）
    fireEvent.change(textarea, { target: { value: "あ".repeat(501) } });
    expect(button.disabled).toBe(true);
    expect(screen.getByRole("alert").textContent).toContain("500文字以内");
    expect(screen.getByText("501/500")).toBeTruthy();

    // 前後空白を含めて504文字だが trim() 後は500文字ちょうど → 送信可能
    fireEvent.change(textarea, { target: { value: `  ${"あ".repeat(500)}  ` } });
    expect(button.disabled).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("500/500")).toBeTruthy();

    const user = userEvent.setup();
    await user.click(button);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      receiverId: RECEIVER_ID,
      content: "あ".repeat(500),
    });
  });
});
