"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LoadingOverlay } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

/**
 * 未ログインならログイン画面へ戻す（ログイン後の画面すべてに適用）。
 * ログイン状態の確認が終わるまでと、未ログインで遷移するまでの間は中身を描画しない。
 *
 * 実API時は /api/v1/auth/me を呼び出してセッション（HttpOnly Cookie の JWT）を復元し、
 * 有効なセッションがあれば直アクセス先の画面をそのまま描画する。
 * モック時は sessionStorage からログイン状態を復元する。
 */
export function AuthGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user, isReady, restoreSession } = useAuth();

  useEffect(() => {
    if (!isReady) {
      void restoreSession();
      return;
    }
    if (!user) router.replace("/login");
  }, [isReady, user, restoreSession, router]);

  if (!isReady || !user) return <LoadingOverlay label="ログイン状態を確認中" />;
  return <>{children}</>;
}
