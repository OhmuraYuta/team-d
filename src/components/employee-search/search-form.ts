// 社員検索フォームの状態。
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

// ---- トップ画面の検索状態とURLの相互変換 ----
// 検索条件・ページ・表示件数をURLのクエリに持たせ、社員詳細から戻っても復元できるようにする。

/** 表示件数の選択肢（先頭が既定値） */
export const LIMIT_OPTIONS = [6, 10, 20, 50];

export interface HomeSearchState {
  params: EmployeeSearchParams;
  page: number;
  limit: number;
}

/** URLのクエリからトップ画面の検索状態を読む（不正な値は既定値に戻す） */
export function readHomeSearch(query: URLSearchParams): HomeSearchState {
  const params: EmployeeSearchParams = {};
  for (const key of Object.keys(EMPTY_SEARCH_FORM) as (keyof SearchFormState)[]) {
    const value = query.get(key);
    if (value) params[key] = value;
  }
  const page = Number(query.get("page"));
  const limit = Number(query.get("limit"));
  return {
    params,
    page: Number.isInteger(page) && page >= 1 ? page : 1,
    limit: LIMIT_OPTIONS.includes(limit) ? limit : LIMIT_OPTIONS[0],
  };
}

/** トップ画面の検索状態をクエリ文字列にする（既定値は省く。先頭の ? は付けない） */
export function writeHomeSearch({ params, page, limit }: HomeSearchState): string {
  const query = new URLSearchParams(
    Object.entries(params).filter((entry): entry is [string, string] => !!entry[1])
  );
  if (page !== 1) query.set("page", String(page));
  if (limit !== LIMIT_OPTIONS[0]) query.set("limit", String(limit));
  return query.toString();
}

/** フォームの入力欄に戻す値（URLの条件を初期値にするため） */
export function toSearchForm(params: EmployeeSearchParams): SearchFormState {
  return { ...EMPTY_SEARCH_FORM, ...params };
}

const LAST_HOME_QUERY_KEY = "teamd:lastHomeQuery";

/** 社員詳細の「戻る」で使うため、トップ画面の最新のクエリを覚えておく */
export function rememberHomeQuery(query: string): void {
  try {
    sessionStorage.setItem(LAST_HOME_QUERY_KEY, query);
  } catch {
    /* ストレージが使えなくても戻り先が "/" になるだけ */
  }
}

/** 検索条件つきのトップ画面のURL（覚えていなければ "/"） */
export function lastHomeHref(): string {
  try {
    const query = sessionStorage.getItem(LAST_HOME_QUERY_KEY);
    return query ? `/?${query}` : "/";
  } catch {
    return "/";
  }
}
