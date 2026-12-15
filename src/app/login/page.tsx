"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Button, Field, Input } from "@/components/ui";
import { login } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

/**
 * ログイン画面（Figma 03-01 / 03-02 / 03-03 準拠）。
 * PC（lg以上）: 左に斜めカットの建物写真+ロゴ、右にログインカード。
 * スマホ（lg未満）: ヒーローを隠し、中央にカードのみ。
 * 認証はモックAPI（login）+ 認証コンテキスト（useAuth）に接続。
 * 成功したらそのままトップへ移動し、失敗したら入力欄の下にエラーを表示する（仕様書 5.1「エラー表示エリア」）。
 * どちらの欄が違うかは区別しない（存在する社員IDを探る手がかりにしないため）。
 */
export default function LoginPage() {
  const router = useRouter();
  const { signIn } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  /** 失敗時: エラーを出し、パスワードだけ空にして入力し直せるようにする */
  function fail(message: string) {
    setError(message);
    if (passwordRef.current) {
      passwordRef.current.value = "";
      passwordRef.current.focus();
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    const formData = new FormData(e.currentTarget);
    const employeeId = String(formData.get("employeeId") ?? "");
    const password = String(formData.get("password") ?? "");
    setSubmitting(true);
    try {
      const res = await login({ employeeId, password });
      if (res.success) {
        signIn(res.user);
        // ログイン画面は履歴に残さない（戻るでログイン画面に戻らない）
        router.replace("/");
        return;
      }
      fail(res.message);
    } catch {
      fail("通信エラーが発生しました。時間をおいて再度お試しください。");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 lg:justify-end lg:px-0 lg:pr-[9%]">
      {/* 左：ヒーロー（PCのみ）。斜めカットは clip-path で表現し、写真はそのまま使用 */}
      <div
        className="absolute inset-y-0 left-0 hidden w-[56%] lg:block"
        style={{ clipPath: "polygon(0 0, 100% 0, 82% 100%, 0 100%)" }}
        aria-hidden
      >
        <Image src="/images/login/building.png" alt="" fill sizes="56vw" className="object-cover" />
        <div className="absolute top-1/2 left-[6%] w-[62%] max-w-[520px] -translate-y-1/2">
          <Image
            src="/images/logo.png"
            alt="社員情報活用システム"
            width={673}
            height={132}
            className="h-auto w-full"
          />
        </div>
      </div>

      {/* 右：ログインカード */}
      <div className="relative z-10 w-full max-w-[360px] lg:max-w-[440px]">
        <form
          method="post"
          onSubmit={handleSubmit}
          className="flex flex-col gap-6 rounded-lg bg-card px-8 py-10 shadow-card sm:px-10"
        >
          <h1 className="text-center text-2xl font-medium text-foreground">ログイン</h1>

          <div className="flex flex-col gap-4">
            <Field label="社員ID" htmlFor="employeeId">
              <Input
                id="employeeId"
                name="employeeId"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="社員IDを入力してください"
                onChange={() => setError(null)}
                aria-invalid={error !== null}
                aria-describedby={error ? "login-error" : undefined}
                className="aria-invalid:border-destructive"
                required
              />
            </Field>
            <Field label="パスワード" htmlFor="password">
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="パスワードを入力してください"
                ref={passwordRef}
                onChange={() => setError(null)}
                aria-invalid={error !== null}
                aria-describedby={error ? "login-error" : undefined}
                className="aria-invalid:border-destructive"
                required
              />
            </Field>
            {/* エラー表示エリア。表示した瞬間にスクリーンリーダーでも読み上げる */}
            {error && (
              <p id="login-error" role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>

          <div className="flex justify-center pt-2">
            <Button
              type="submit"
              isLoading={submitting}
              className="w-full max-w-[250px] font-bold shadow-card"
            >
              ログイン
            </Button>
          </div>
        </form>
      </div>
    </main>
  );
}
