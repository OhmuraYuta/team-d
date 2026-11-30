import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { AuthGuard } from "@/components/layout/AuthGuard";

// ログイン後の画面はすべてこのシェル（サイドバー / ハンバーガー）の中に入る。
// /login はこのグループの外にあるためシェルは適用されない。
// 未ログインで開いた場合は AuthGuard がログイン画面へ戻す。
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard>
      <AppShell>{children}</AppShell>
    </AuthGuard>
  );
}
