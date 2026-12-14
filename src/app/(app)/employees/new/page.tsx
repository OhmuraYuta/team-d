"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { lastHomeHref } from "@/components/employee-search";
import { EmployeeCreateView } from "../_components/EmployeeCreateView";

/** 社員新規登録（/employees/new）。管理者のみ利用可能。 */
export default function EmployeeCreatePage() {
  const { user } = useAuth();
  // 戻り先はトップ画面の検索条件つきURL。sessionStorage を読むためハイドレーション後に反映する
  const [backHref, setBackHref] = useState("/");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBackHref(lastHomeHref());
  }, []);

  const isAdmin = user?.role === "ADMIN";

  return (
    <div className="xl:flex xl:min-h-0 xl:flex-1 xl:flex-col">
      <Link
        href={backHref}
        className="mb-2.5 inline-flex shrink-0 items-center gap-3 self-start text-base md:mb-[15px]"
      >
        <img src="/images/icons/back.svg" alt="" width={6} height={11} />
        社員新規登録
      </Link>

      {isAdmin ? (
        <EmployeeCreateView backHref={backHref} />
      ) : (
        <div className="rounded-lg border border-input bg-card px-5 py-10 text-center text-sm text-muted-foreground">
          <p>この操作は管理者権限が必要です。</p>
          <Link href={backHref} className="mt-3 inline-block font-medium text-primary underline">
            トップ画面に戻る
          </Link>
        </div>
      )}
    </div>
  );
}
