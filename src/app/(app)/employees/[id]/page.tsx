"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ApiError, getEmployee } from "@/lib/api";
import type { EmployeeDetail } from "@/lib/types";
import { LoadingOverlay } from "@/components/ui";
import { lastHomeHref } from "@/components/employee-search";
import { EmployeeDetailView } from "../_components/EmployeeDetailView";

type State =
  | { status: "loading" }
  | { status: "ok"; employee: EmployeeDetail }
  | { status: "not-found" }
  | { status: "error" };

/** 社員情報詳細（/employees/[id]）。 */
export default function EmployeeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [state, setState] = useState<State>({ status: "loading" });
  // 戻り先はトップ画面の検索条件つきURL。sessionStorage を読むためハイドレーション後に反映する
  const [backHref, setBackHref] = useState("/");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBackHref(lastHomeHref());
  }, []);

  // 社員が切り替わるたびに取得し直す。外部（API）との同期なので effect が適切。
  useEffect(() => {
    let active = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ status: "loading" });
    getEmployee(id)
      .then((employee) => {
        if (!active) return;
        setState(employee ? { status: "ok", employee } : { status: "not-found" });
      })
      .catch((err: unknown) => {
        if (!active) return;
        const notFound = err instanceof ApiError && err.status === 404;
        setState({ status: notFound ? "not-found" : "error" });
      });
    return () => {
      active = false;
    };
  }, [id]);

  return (
    <div className="xl:flex xl:min-h-0 xl:flex-1 xl:flex-col">
      <Link
        href={backHref}
        className="mb-2.5 inline-flex shrink-0 items-center gap-3 self-start text-base md:mb-[15px]"
      >
        <img src="/images/icons/back.svg" alt="" width={6} height={11} />
        社員情報詳細
      </Link>

      {state.status === "loading" && <LoadingOverlay label="読み込み中" />}
      {state.status === "ok" && (
        <EmployeeDetailView
          employee={state.employee}
          onProfileUpdated={({ selfPR, hobbyInfo }) => {
            setState((prev) =>
              prev.status === "ok"
                ? { ...prev, employee: { ...prev.employee, selfPR, hobbyInfo } }
                : prev
            );
          }}
        />
      )}
      {state.status === "not-found" && <Notice>指定された社員が見つかりませんでした。</Notice>}
      {state.status === "error" && (
        <Notice>社員情報を取得できませんでした。時間をおいて再度お試しください。</Notice>
      )}
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-input bg-card px-5 py-10 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}
