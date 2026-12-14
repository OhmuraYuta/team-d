// 社員検索フォームの状態。
import type { EmployeeSearchParams } from "@/lib/types";

export interface SearchFormState {
  lastName: string;
  firstName: string;
  employeeId: string;
  departmentId: string;
  locationId: string;
  positionId: string;
  email: string;
  experience: string[];
  project: string[];
  skill: string[];
  credential: string[];
  hobby: string;
}

const SCALAR_SEARCH_KEYS = [
  "lastName",
  "firstName",
  "employeeId",
  "departmentId",
  "locationId",
  "positionId",
  "email",
  "hobby",
] as const;

const ARRAY_SEARCH_KEYS = ["experience", "project", "skill", "credential"] as const;

/** フォームの初期値（空文字・空配列 = 条件なし） */
export const EMPTY_SEARCH_FORM: SearchFormState = {
  lastName: "",
  firstName: "",
  employeeId: "",
  departmentId: "",
  locationId: "",
  positionId: "",
  email: "",
  experience: [],
  project: [],
  skill: [],
  credential: [],
  hobby: "",
};

/** 空文字・空配列の項目を除いて API の検索条件にする */
export function toSearchParams(form: SearchFormState): EmployeeSearchParams {
  const params: EmployeeSearchParams = {};
  for (const key of SCALAR_SEARCH_KEYS) {
    const value = form[key];
    if (value !== "") params[key] = value;
  }
  for (const key of ARRAY_SEARCH_KEYS) {
    const values = form[key].filter((v) => v !== "");
    if (values.length > 0) params[key] = values;
  }
  return params;
}

// ---- トップ画面の検索状態とURLの相互変換 ----
// 検索条件・ページ・表示件数をURLのクエリに持たせ、社員詳細から戻っても復元できるようにする。

/** 表示件数の選択肢 */
export const PER_PAGE_OPTIONS = [6, 10, 20, 50];

/** 表示件数の既定値（AI_SPECIFICATION.md 4.2 の perPage デフォルトに合わせる） */
export const DEFAULT_PER_PAGE = 20;

export interface HomeSearchState {
  params: EmployeeSearchParams;
  page: number;
  perPage: number;
}

/** URLのクエリからトップ画面の検索状態を読む（不正な値は既定値に戻す） */
export function readHomeSearch(query: URLSearchParams): HomeSearchState {
  const params: EmployeeSearchParams = {};
  for (const key of SCALAR_SEARCH_KEYS) {
    const value = query.get(key);
    if (value) params[key] = value;
  }
  for (const key of ARRAY_SEARCH_KEYS) {
    const values = Array.from(
      new Set(
        query
          .getAll(key)
          .map((v) => v.trim())
          .filter(Boolean)
      )
    );
    if (values.length > 0) params[key] = values;
  }
  const page = Number(query.get("page"));
  const perPage = Number(query.get("perPage"));
  return {
    params,
    page: Number.isInteger(page) && page >= 1 && page <= 10000 ? page : 1,
    perPage: PER_PAGE_OPTIONS.includes(perPage) ? perPage : DEFAULT_PER_PAGE,
  };
}

/** トップ画面の検索状態をクエリ文字列にする（既定値は省く。先頭の ? は付けない） */
export function writeHomeSearch({ params, page, perPage }: HomeSearchState): string {
  const query = new URLSearchParams();
  for (const key of SCALAR_SEARCH_KEYS) {
    const value = params[key];
    if (value) query.set(key, value);
  }
  for (const key of ARRAY_SEARCH_KEYS) {
    const values = params[key];
    if (values) {
      for (const value of values) {
        if (value) query.append(key, value);
      }
    }
  }
  if (page !== 1) query.set("page", String(page));
  if (perPage !== DEFAULT_PER_PAGE) query.set("perPage", String(perPage));
  return query.toString();
}

/** フォームの入力欄に戻す値（URLの条件を初期値にするため） */
export function toSearchForm(params: EmployeeSearchParams): SearchFormState {
  return {
    ...EMPTY_SEARCH_FORM,
    lastName: params.lastName ?? "",
    firstName: params.firstName ?? "",
    employeeId: params.employeeId ?? "",
    departmentId: params.departmentId ?? "",
    locationId: params.locationId ?? "",
    positionId: params.positionId ?? "",
    email: params.email ?? "",
    hobby: params.hobby ?? "",
    experience: [...(params.experience ?? [])],
    project: [...(params.project ?? [])],
    skill: [...(params.skill ?? [])],
    credential: [...(params.credential ?? [])],
  };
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

const HOME_STATUS_MESSAGE_KEY = "teamd:homeStatusMessage";

/** トップ画面遷移後に1回だけ表示する完了メッセージを保存する */
export function rememberHomeStatusMessage(message: string): void {
  try {
    sessionStorage.setItem(HOME_STATUS_MESSAGE_KEY, message);
  } catch {
    /* ストレージが使えない場合は通知なしで遷移する */
  }
}

/** 保存済みのトップ画面向け完了メッセージを取り出して消去する */
export function consumeHomeStatusMessage(): string | null {
  try {
    const message = sessionStorage.getItem(HOME_STATUS_MESSAGE_KEY);
    if (message !== null) {
      sessionStorage.removeItem(HOME_STATUS_MESSAGE_KEY);
    }
    return message;
  } catch {
    return null;
  }
}
