"use client";

import type { ReactNode } from "react";
import { useSelectedLayoutSegment } from "next/navigation";
import { cn } from "@/lib/utils";
import { EmployeeSearchPanel } from "./_components/EmployeeSearchPanel";

/**
 * 社員検索 / 社員情報詳細（AI_SPECIFICATION.md 5.3 / Figma「06-01 社員情報詳細」準拠）。
 * - PC（xl以上）: 左に社員検索パネル、右に詳細（children）の2ペイン
 * - xl未満: 一覧（/employees）と詳細（/employees/[id]）を別ページとして1ペインで表示
 * 検索パネルはこのレイアウトに置くため、別の社員を選んでも検索条件と一覧が保たれる。
 */
export default function EmployeesLayout({ children }: { children: ReactNode }) {
  // 詳細を開いているときは社員の id が入る
  const selectedId = useSelectedLayoutSegment();

  return (
    <div className="xl:grid xl:grid-cols-[360px_minmax(0,1fr)] 2xl:grid-cols-[450px_minmax(0,1fr)]">
      <div className={cn("xl:pr-4", selectedId && "hidden xl:block")}>
        <EmployeeSearchPanel selectedId={selectedId} />
      </div>
      <div
        className={cn(
          "min-w-0 xl:border-l xl:border-input xl:pl-[15px]",
          !selectedId && "hidden xl:block"
        )}
      >
        {children}
      </div>
    </div>
  );
}
