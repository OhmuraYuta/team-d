// @vitest-environment jsdom
/**
 * 仕様: AI_SPECIFICATION.md 5.2「トップ画面（ありがとうメッセージタイムライン）」
 *       docs/test-specification-report.md TC-MSG-001, TC-MSG-006
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThankYouMessages } from "@/app/(app)/_components/ThankYouMessages";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    }
  );
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation(() => ({
      matches: false,
      media: "",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("ありがとうメッセージタイムライン UI (TC-MSG-001, TC-MSG-006)", () => {
  it("TC-MSG-001: 最新5件のみをカード形式で表示し、表示件数5件を示す", async () => {
    const messages = Array.from({ length: 6 }, (_, i) => ({
      id: `01907d73-12ab-7cde-8901-abcdef01234${i}`,
      senderId: `01907d72-f12a-7abc-bcde-1234567890a${i}`,
      senderName: `送信者${i + 1}`,
      receiverId: "01907d72-b7b5-7798-8cd3-4927b233a0c2",
      receiverName: "大村 悠太",
      content: `メッセージ本文${i + 1}`,
      createdAt: `2026-12-14T1${5 - i}:00:00Z`,
    }));

    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/messages/latest")) {
        return Promise.resolve(new Response(JSON.stringify(messages), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ photoUrl: null }), { status: 200 }));
    });

    render(<ThankYouMessages />);

    expect(await screen.findByText("表示件数：5件")).toBeTruthy();
    expect(screen.getAllByText("メッセージ本文1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("メッセージ本文5").length).toBeGreaterThan(0);
    expect(screen.queryByText("メッセージ本文6")).toBeNull();
  });

  it("TC-MSG-006: HTML/スクリプト文字列が script 要素にならずエスケープされたテキストとして安全に表示される", async () => {
    const xssPayload = "<script>alert(1)</script>";
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/messages/latest")) {
        return Promise.resolve(
          new Response(
            JSON.stringify([
              {
                id: "01907d73-12ab-7cde-8901-abcdef012345",
                senderId: "01907d72-f12a-7abc-bcde-1234567890ab",
                senderName: "青木 大隼",
                receiverId: "01907d72-b7b5-7798-8cd3-4927b233a0c2",
                receiverName: "大村 悠太",
                content: xssPayload,
                createdAt: "2026-12-14T10:00:00Z",
              },
            ]),
            { status: 200 }
          )
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ photoUrl: null }), { status: 200 }));
    });

    const { container } = render(<ThankYouMessages />);
    await waitFor(() => {
      expect(screen.getAllByText(xssPayload).length).toBeGreaterThan(0);
    });
    expect(container.querySelector("script")).toBeNull();
  });

  it("送った人（写真・名前）と受け取った人の名前が、それぞれの社員詳細へのリンクになる", async () => {
    const senderId = "01907d72-f12a-7abc-bcde-1234567890ab";
    const receiverId = "01907d72-b7b5-7798-8cd3-4927b233a0c2";
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/messages/latest")) {
        return Promise.resolve(
          new Response(
            JSON.stringify([
              {
                id: "01907d73-12ab-7cde-8901-abcdef012345",
                senderId,
                senderName: "青木 大隼",
                receiverId,
                receiverName: "大村 悠太",
                content: "ありがとうございました",
                createdAt: "2026-12-14T10:00:00Z",
              },
            ]),
            { status: 200 }
          )
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ photoUrl: null }), { status: 200 }));
    });

    render(<ThankYouMessages />);

    const senderLinks = await screen.findAllByRole("link", { name: "青木 大隼" });
    const receiverLinks = screen.getAllByRole("link", { name: "大村 悠太" });
    // PC表示とスマホ表示の両方に描画される
    expect(senderLinks.length).toBeGreaterThan(0);
    expect(receiverLinks.length).toBeGreaterThan(0);
    for (const link of senderLinks) {
      expect(link.getAttribute("href")).toBe(`/employees/${senderId}`);
    }
    for (const link of receiverLinks) {
      expect(link.getAttribute("href")).toBe(`/employees/${receiverId}`);
    }
    // 本文はリンクにしない
    for (const text of screen.getAllByText("ありがとうございました")) {
      expect(text.closest("a")).toBeNull();
    }
  });
});
