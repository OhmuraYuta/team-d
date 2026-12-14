// @vitest-environment jsdom
/**
 * 仕様: AI_SPECIFICATION.md 5.2「検索結果一覧」, 5.3「社員詳細画面（権限別ボタン表示）」
 *       docs/test-specification-report.md TC-EMP-005, TC-EMP-008, TC-EMP-016, TC-AUTH-014
 */
import { useEffect, type ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SearchResults } from "@/app/(app)/_components/SearchResults";
import { EmployeeDetailView } from "@/app/(app)/employees/_components/EmployeeDetailView";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import type { AuthUser, EmployeeDetail, EmployeeSummary } from "@/lib/types";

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

const EMP1_ID = "01907d72-b7b5-7798-8cd3-4927b233a0c2";
const EMP2_ID = "01907d72-f12a-7abc-bcde-1234567890ab";

const EMP2_USER: AuthUser = {
  id: EMP2_ID,
  employeeId: "EMP002",
  lastName: "青木",
  firstName: "大隼",
  role: "EMPLOYEE",
};

const EMP1_SUMMARY: EmployeeSummary = {
  id: EMP1_ID,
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
};

const EMP1_DETAIL: EmployeeDetail = {
  id: EMP1_ID,
  employeeId: "EMP001",
  lastName: "大村",
  firstName: "悠太",
  email: "yuta.ohmura@example.com",
  department: "技術開発部",
  location: "技術センター",
  position: "チーフエンジニア",
  photoUrl: null,
  skills: ["React"],
  credentials: ["応用情報技術者"],
  experiences: ["システム設計"],
  projects: [{ name: "新製品制御システム開発", startDate: "2025-04-01", endDate: "2026-03-31" }],
  selfPR: "フルスタック開発",
  hobbyInfo: "キャンプ",
  seat: {
    id: "01907d74-e3ba-7abc-bcde-555555555512",
    locationId: "01907d72-0001-7000-8000-000000000002",
    floor: "3F",
    seatCode: "A-12",
    x: 25,
    y: 12,
  },
};

function SignedIn({ user, children }: { user: AuthUser; children: ReactNode }) {
  const { signIn } = useAuth();
  useEffect(() => {
    signIn(user);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <>{children}</>;
}

afterEach(() => {
  cleanup();
});

describe("社員検索結果・社員詳細 UI (TC-EMP-005, TC-EMP-008, TC-EMP-016, TC-AUTH-014)", () => {
  it("TC-EMP-005: 検索結果が0件のとき適切な空状態メッセージを表示する", () => {
    render(
      <AuthProvider>
        <SignedIn user={EMP2_USER}>
          <SearchResults
            results={[]}
            totalCount={0}
            loading={false}
            page={1}
            perPage={20}
            onPageChange={vi.fn()}
            onPerPageChange={vi.fn()}
          />
        </SignedIn>
      </AuthProvider>
    );

    expect(screen.getByText("0件")).toBeTruthy();
    expect(screen.getByText("条件に一致する社員が見つかりませんでした。")).toBeTruthy();
  });

  it("TC-EMP-008: 検索結果から社員詳細画面 /employees/[id] への遷移リンクが表示される", () => {
    render(
      <AuthProvider>
        <SignedIn user={EMP2_USER}>
          <SearchResults
            results={[EMP1_SUMMARY]}
            totalCount={1}
            loading={false}
            page={1}
            perPage={20}
            onPageChange={vi.fn()}
            onPerPageChange={vi.fn()}
          />
        </SignedIn>
      </AuthProvider>
    );

    const link = screen.getByRole("link", { name: /大村/ });
    expect(link.getAttribute("href")).toBe(`/employees/${EMP1_ID}`);
  });

  it("TC-EMP-016 / TC-AUTH-014: 一般社員が他社員の詳細画面を開いたときプロフィール編集・パスワード変更ボタンは非表示", () => {
    render(
      <AuthProvider>
        <SignedIn user={EMP2_USER}>
          <EmployeeDetailView employee={EMP1_DETAIL} />
        </SignedIn>
      </AuthProvider>
    );

    expect(screen.queryByRole("button", { name: /プロフィール/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /パスワードを変更/ })).toBeNull();
  });
});
