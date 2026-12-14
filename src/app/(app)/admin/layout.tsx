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
    <div className="mx-auto flex min-h-[calc(100dvh-91px)] w-full max-w-[1260px] flex-col gap-5 lg:h-[calc(100dvh-99px)] lg:min-h-[640px]">
      {children}
    </div>
  );
}
