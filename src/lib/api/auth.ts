// 認証系API（AI_SPECIFICATION.md 4.1）
import type {
  AuthUser,
  ChangeMyPasswordInput,
  ErrorResponse,
  LoginRequest,
  LoginSuccessResponse,
  PasswordChangeResponse,
} from "@/lib/types";
import { API_BASE, USE_MOCK, apiFetch, withMock } from "./client";
import { mockChangeMyPassword, mockLogin } from "./mock/handlers";

/**
 * POST /auth/login
 * 成功/失敗のどちらもレスポンスボディで返す（403ロック等も throw せず判定できるようにする）。
 */
export async function login(req: LoginRequest): Promise<LoginSuccessResponse | ErrorResponse> {
  return withMock(
    () => mockLogin(req),
    async () => {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req),
      });
      return (await res.json()) as LoginSuccessResponse | ErrorResponse;
    }
  );
}

/**
 * GET /auth/me
 * 現在ログイン中のユーザー情報を取得する（リロード・URL直アクセス時のセッション復元用）。
 * 未認証（401）やロック（403）等の場合は null を返す。
 */
export async function getMe(): Promise<AuthUser | null> {
  const res = await fetch(`${API_BASE}/auth/me`, {
    method: "GET",
    credentials: "include",
  });
  if (!res.ok) return null;
  const body = (await res.json().catch(() => null)) as LoginSuccessResponse | ErrorResponse | null;
  return body && body.success ? body.user : null;
}

/**
 * POST /auth/logout
 * ログアウト。サーバー側で `token` Cookie を即時失効させる。
 * モック時はクライアント状態のクリアのみ（auth-context 側で実施）。
 */
export async function logout(): Promise<void> {
  if (USE_MOCK) return;
  await fetch(`${API_BASE}/auth/logout`, { method: "POST", credentials: "include" }).catch(() => {
    /* 通信エラー時もクライアント側のログアウト処理は続行する */
  });
}

/**
 * PUT /auth/password
 * ログイン中ユーザー自身のパスワードを変更する。
 */
export async function changeMyPassword(
  input: ChangeMyPasswordInput,
  mockUserId?: string
): Promise<PasswordChangeResponse> {
  return withMock(
    () => mockChangeMyPassword(mockUserId ?? "", input),
    () =>
      apiFetch<PasswordChangeResponse>("/auth/password", {
        method: "PUT",
        body: JSON.stringify(input),
      })
  );
}
