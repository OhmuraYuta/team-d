"use client";

import { EmployeeFormView } from "./EmployeeFormView";

/**
 * 新規社員登録フォーム（共通フォーム EmployeeFormView の新規登録モード）。
 */
export function EmployeeCreateView({ backHref }: { backHref: string }) {
  return <EmployeeFormView mode="create" backHref={backHref} />;
}
