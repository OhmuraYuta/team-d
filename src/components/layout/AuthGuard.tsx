"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LoadingOverlay } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

/**
 * 未ログインならログイン画面へ戻す（ログイン後の画面すべてに適用）。
 * ログイン状態の確認が終わるまでと、未ログインで遷移するまでの間は中身を描画しない。
 *
 * 注: モック時は Cookie が無くサーバー側で判定できないため、画面側で判定している。
 * 実API時はリロードでログイン状態を復元する手段（/auth/me 等）がまだ無く、
 * リロードのたびにログイン画面へ戻る。復元処理は auth-context 側で追加する。
 */
export function AuthGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user, isReady } = useAuth();

  useEffect(() => {
    if (isReady && !user) router.replace("/login");
  }, [isReady, user, router]);

  if (!isReady || !user) return <LoadingOverlay label="ログイン状態を確認中" />;
  return <>{children}</>;
}
