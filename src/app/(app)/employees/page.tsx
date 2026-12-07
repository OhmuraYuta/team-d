import { redirect } from "next/navigation";

/** 社員の一覧・検索はトップ画面に統合したため、/employees はトップへ戻す。 */
export default function EmployeesPage() {
  redirect("/");
}
