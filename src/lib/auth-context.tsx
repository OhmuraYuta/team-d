"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { AuthUser } from "@/lib/types";
import { getMe, logout as apiLogout } from "@/lib/api/auth";
import { onUnauthorized, USE_MOCK } from "@/lib/api/client";

const STORAGE_KEY = "teamd:mockUser";

interface AuthContextValue {
  /** ログイン中のユーザー。未ログインは null。 */
  user: AuthUser | null;
  /** 初期復元が完了したか（未完了の間はガード側でローディング表示に使う） */
  isReady: boolean;
  /** 保護画面の表示前にセッション復元を行う（未復元時のみ実行）。 */
  restoreSession: () => Promise<void>;
  /** ログイン成功時に呼ぶ。ユーザーを保持する。 */
  signIn: (user: AuthUser) => void;
  /** ログアウト。サーバー側Cookie失効（実API時）とクライアント状態のクリア。 */
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * 現在ログインユーザーを保持する最小のクライアント状態。
 * 実API時は HttpOnly Cookie の JWT が真実であり、認証・認可の本体は
 * 認証API + proxy.ts 側で行う。ここは role によるUI出し分けや画面状態の復元に使う。
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isReady, setIsReady] = useState(false);
  const isReadyRef = useRef(false);
  const restoringRef = useRef<Promise<void> | null>(null);
  const authVersionRef = useRef(0);

  useEffect(() => {
    return onUnauthorized(() => {
      authVersionRef.current += 1;
      setUser(null);
      isReadyRef.current = true;
      setIsReady(true);
    });
  }, []);

  const restoreSession = useCallback(async () => {
    if (isReadyRef.current) return;
    if (restoringRef.current) return restoringRef.current;

    const version = authVersionRef.current;
    const run = (async () => {
      if (USE_MOCK) {
        let restored: AuthUser | null = null;
        try {
          const raw = sessionStorage.getItem(STORAGE_KEY);
          if (raw) restored = JSON.parse(raw) as AuthUser;
        } catch {
          /* 破損データは無視 */
        }
        if (authVersionRef.current === version) {
          setUser(restored);
          isReadyRef.current = true;
          setIsReady(true);
        }
        return;
      }

      try {
        const me = await getMe();
        if (authVersionRef.current === version) {
          setUser(me);
          isReadyRef.current = true;
          setIsReady(true);
        }
      } catch {
        if (authVersionRef.current === version) {
          setUser(null);
          isReadyRef.current = true;
          setIsReady(true);
        }
      }
    })().finally(() => {
      restoringRef.current = null;
    });

    restoringRef.current = run;
    return run;
  }, []);

  const signIn = (u: AuthUser) => {
    authVersionRef.current += 1;
    setUser(u);
    isReadyRef.current = true;
    setIsReady(true);
    if (USE_MOCK) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(u));
  };

  const signOut = async () => {
    authVersionRef.current += 1;
    await apiLogout();
    setUser(null);
    isReadyRef.current = true;
    setIsReady(true);
    if (USE_MOCK) sessionStorage.removeItem(STORAGE_KEY);
  };

  return (
    <AuthContext.Provider value={{ user, isReady, restoreSession, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth は AuthProvider の内側で使用してください。");
  }
  return ctx;
}
