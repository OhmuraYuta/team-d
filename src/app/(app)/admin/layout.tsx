"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LoadingOverlay } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

/**
 * 管理者画面共通レイアウト（AI_SPECIFICATION.md 2・5.5・6.1）。
 * クライアント側でも ADMIN ロールを検証し、一般社員はトップ画面へ戻す。
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user, isReady } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  useEffect(() => {
    if (isReady && user && !isAdmin) {
      router.replace("/");
    }
  }, [isReady, user, isAdmin, router]);

  if (!isReady || !user || !isAdmin) {
    return <LoadingOverlay label="管理者権限を確認中" />;
  }

  return (
    <div className="mx-auto flex w-full max-w-[1260px] flex-col gap-5">
      <header className="flex flex-col gap-1 border-b border-border pb-3">
        <h1 className="text-xl font-bold text-foreground md:text-2xl">管理者メニュー</h1>
        <p className="text-sm text-muted-foreground">
          社員検索や社員情報登録で使用するマスタデータの追加・編集・削除を行います。
        </p>
      </header>
      {children}
    </div>
  );
}
