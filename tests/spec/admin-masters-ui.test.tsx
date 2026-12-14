// @vitest-environment jsdom
/**
 * 仕様: AI_SPECIFICATION.md 2「ロールと権限」, 5.5「社員・座席管理画面（マスタ管理）」
 */
import { useEffect, type ReactNode } from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminLayout from "@/app/(app)/admin/layout";
import { MasterManagementSection } from "@/app/(app)/admin/_components/MasterManagementSection";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import type { AuthUser, MasterItem, MasterType } from "@/lib/types";

const replaceMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: replaceMock }),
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

function SignedInWrapper({ user, children }: { user: AuthUser; children: ReactNode }) {
  const { signIn } = useAuth();
  useEffect(() => {
    signIn(user);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <>{children}</>;
}

const INITIAL_MASTERS: Record<MasterType, MasterItem[]> = {
  departments: [{ id: "01907d72-0000-7000-8000-000000000001", name: "技術開発部" }],
  locations: [
    { id: "01907d72-0000-7000-8000-000000000010", name: "本社" },
    { id: "01907d72-0000-7000-8000-000000000011", name: "技術センター" },
  ],
  positions: [{ id: "01907d72-0000-7000-8000-000000000020", name: "部長" }],
  skills: [
    { id: "01907d72-0000-7000-8000-000000000030", name: "React" },
    { id: "01907d72-0000-7000-8000-000000000031", name: "TypeScript" },
  ],
  credentials: [{ id: "01907d72-0000-7000-8000-000000000040", name: "応用情報技術者" }],
  experiences: [{ id: "01907d72-0000-7000-8000-000000000050", name: "要件定義" }],
  projects: [{ id: "01907d72-0000-7000-8000-000000000060", name: "社内ポータル刷新" }],
};

function setupDefaultMasterFetch() {
  fetchMock.mockImplementation((input: string | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";

    if (method === "GET") {
      for (const [type, list] of Object.entries(INITIAL_MASTERS)) {
        if (url === `/api/v1/${type}`) {
          return Promise.resolve(new Response(JSON.stringify(list), { status: 200 }));
        }
      }
    }

    return Promise.resolve(new Response(JSON.stringify({ success: false }), { status: 404 }));
  });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  setupDefaultMasterFetch();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  replaceMock.mockReset();
});

describe("管理者画面レイアウト (AdminLayout)", () => {
  it("一般社員(EMPLOYEE)はトップ(/)へリダイレクトされ、管理画面を描画しない", async () => {
    render(
      <AuthProvider>
        <SignedInWrapper user={EMPLOYEE_USER}>
          <AdminLayout>
            <div>管理コンテンツ</div>
          </AdminLayout>
        </SignedInWrapper>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/");
    });
    expect(screen.queryByText("管理コンテンツ")).toBeNull();
  });

  it("管理者(ADMIN)はリダイレクトされず管理者メニューを描画する", async () => {
    render(
      <AuthProvider>
        <SignedInWrapper user={ADMIN_USER}>
          <AdminLayout>
            <div>管理コンテンツ</div>
          </AdminLayout>
        </SignedInWrapper>
      </AuthProvider>
    );

    expect(await screen.findByRole("heading", { name: "管理者メニュー" })).toBeTruthy();
    expect(screen.getByText("管理コンテンツ")).toBeTruthy();
    expect(replaceMock).not.toHaveBeenCalled();
  });
});

describe("マスタ管理UI (MasterManagementSection)", () => {
  it("7種マスタのタブ切替・新規追加・重複エラー表示ができる", async () => {
    const user = userEvent.setup();

    fetchMock.mockImplementation((input: string | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (method === "GET") {
        for (const [type, list] of Object.entries(INITIAL_MASTERS)) {
          if (url === `/api/v1/${type}`) {
            return Promise.resolve(new Response(JSON.stringify(list), { status: 200 }));
          }
        }
      }

      if (method === "POST" && url === "/api/v1/admin/masters/locations") {
        const body = JSON.parse(String(init?.body)) as { name: string };
        if (body.name === "本社") {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                success: false,
                error: "CONFLICT",
                message: "同じ名称の拠点が既に登録されています。",
              }),
              { status: 409 }
            )
          );
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              item: { id: "01907d72-0000-7000-8000-000000000099", name: body.name },
              message: "拠点を登録しました。",
            }),
            { status: 201 }
          )
        );
      }

      return Promise.resolve(new Response(JSON.stringify({ success: false }), { status: 404 }));
    });

    render(<MasterManagementSection />);

    expect(await screen.findByText("本社")).toBeTruthy();
    expect(screen.getByText("技術センター")).toBeTruthy();

    // 空欄で送信するとクライアントバリデーションエラーになる
    await user.click(screen.getByRole("button", { name: "追加" }));
    expect((await screen.findByRole("alert")).textContent).toContain("拠点名を入力してください。");

    // 拠点を追加
    const input = screen.getByLabelText(/拠点名/);
    await user.type(input, "大阪支社");
    await user.click(screen.getByRole("button", { name: "追加" }));

    expect(await screen.findByText("大阪支社")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("拠点を登録しました。");

    // 重複エラーを表示
    await user.type(input, "本社");
    await user.click(screen.getByRole("button", { name: "追加" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "同じ名称の拠点が既に登録されています。"
    );

    // スキルタブへ切り替え
    await user.click(screen.getByRole("tab", { name: /スキル/ }));
    expect(await screen.findByText("React")).toBeTruthy();
    expect(screen.getByText("TypeScript")).toBeTruthy();
  });

  it("インライン編集と確認ダイアログ経由の削除ができる", async () => {
    const user = userEvent.setup();

    fetchMock.mockImplementation((input: string | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (method === "GET") {
        for (const [type, list] of Object.entries(INITIAL_MASTERS)) {
          if (url === `/api/v1/${type}`) {
            return Promise.resolve(new Response(JSON.stringify(list), { status: 200 }));
          }
        }
      }

      if (
        method === "PUT" &&
        url === "/api/v1/admin/masters/locations/01907d72-0000-7000-8000-000000000010"
      ) {
        const body = JSON.parse(String(init?.body)) as { name: string };
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              item: { id: "01907d72-0000-7000-8000-000000000010", name: body.name },
              message: "拠点を更新しました。",
            }),
            { status: 200 }
          )
        );
      }

      if (
        method === "DELETE" &&
        url === "/api/v1/admin/masters/locations/01907d72-0000-7000-8000-000000000011"
      ) {
        return Promise.resolve(new Response(null, { status: 204 }));
      }

      return Promise.resolve(new Response(JSON.stringify({ success: false }), { status: 404 }));
    });

    render(<MasterManagementSection />);

    const honshaItem = (await screen.findByText("本社")).closest("li")!;
    await user.click(within(honshaItem).getByRole("button", { name: "編集" }));

    const editInput = within(honshaItem).getByRole("textbox");
    await user.clear(editInput);
    await user.type(editInput, "東京本社");
    await user.click(within(honshaItem).getByRole("button", { name: "保存" }));

    expect(await screen.findByText("東京本社")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("拠点を更新しました。");

    const techCenterItem = screen.getByText("技術センター").closest("li")!;
    await user.click(within(techCenterItem).getByRole("button", { name: "削除" }));

    const confirmButton = await screen.findByRole("button", { name: "削除する" });
    await user.click(confirmButton);

    await waitFor(() => {
      expect(screen.queryByText("技術センター")).toBeNull();
    });
    expect(screen.getByRole("status").textContent).toContain("「技術センター」を削除しました。");
  });
});
