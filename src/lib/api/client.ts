// APIクライアントの基盤。モック/実APIの切替とfetchラッパを提供する。
//
// NEXT_PUBLIC_USE_MOCK=true の間は各エンドポイント関数がモック応答を返す。
// false にすると /api/v1 への実fetchに切り替わる（バックエンドのAPI完成後）。

export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK === "true";

/** 実APIのベースURL（AI_SPECIFICATION.md 4.） */
export const API_BASE = "/api/v1";

/** 実API呼び出しが非2xxを返したときに投げるエラー。 */
export class ApiError extends Error {
  constructor(
    public status: number,
    public body: unknown
  ) {
    super(`API error ${status}`);
    this.name = "ApiError";
  }
}

type UnauthorizedListener = () => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

/** API から 401 Unauthorized が返ったときの通知購読を登録する。 */
export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * モック/実APIを切り替える。モック時は擬似遅延を挟み、ローディング表示を確認できるようにする。
 * @param mockFn モックの結果を返す関数
 * @param realFn 実APIを呼ぶ関数
 */
export async function withMock<T>(
  mockFn: () => T,
  realFn: () => Promise<T>,
  simulatedDelayMs = 300
): Promise<T> {
  if (USE_MOCK) {
    await delay(simulatedDelayMs);
    return mockFn();
  }
  return realFn();
}

/** JSON前提のfetchラッパ。Cookie（JWT）を送るため credentials: include。 */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...init,
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers ?? {}),
    },
  });
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const isAccountLocked =
      res.status === 403 &&
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      (body as { error?: unknown }).error === "ACCOUNT_LOCKED";
    if (res.status === 401 || isAccountLocked) {
      unauthorizedListeners.forEach((fn) => fn());
    }
    throw new ApiError(res.status, body);
  }
  return body as T;
}

/** クエリ文字列を組み立てる（空値は除外。数値・配列も受け付ける）。 */
export function toQueryString(
  params: Record<string, string | number | string[] | undefined>
): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== "") qs.append(key, item);
      }
    } else {
      qs.append(key, String(value));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : "";
}
