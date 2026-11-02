// 社員検索フォームの状態。トップ画面と社員検索パネルで共有する。
import type { EmployeeSearchParams } from "@/lib/types";

/** フォームの初期値（空文字 = 条件なし） */
export const EMPTY_SEARCH_FORM = {
  lastName: "",
  firstName: "",
  employeeId: "",
  departmentId: "",
  locationId: "",
  positionId: "",
  email: "",
  experience: "",
  project: "",
  skill: "",
  credential: "",
  hobby: "",
};

export type SearchFormState = typeof EMPTY_SEARCH_FORM;

/** 空文字の項目を除いて API の検索条件にする */
export function toSearchParams(form: SearchFormState): EmployeeSearchParams {
  return Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ""));
}
