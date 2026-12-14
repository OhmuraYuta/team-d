"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ApiError, getMaxFailedAttempts, updateMaxFailedAttempts } from "@/lib/api";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Spinner,
} from "@/components/ui";

function extractApiErrorMessage(err: unknown, fallback: string): string {
  if (
    err instanceof ApiError &&
    err.body &&
    typeof err.body === "object" &&
    "message" in err.body &&
    typeof (err.body as { message?: unknown }).message === "string"
  ) {
    return (err.body as { message: string }).message;
  }
  return fallback;
}

/**
 * 管理者向けセキュリティ設定パネル（AI_SPECIFICATION.md 5.5）。
 * ログイン失敗許容回数（アカウントロックまでの連続失敗回数）の確認・変更を行う。
 */
export function SecuritySettingsSection() {
  const inputId = useId();
  const helpId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const [savedValue, setSavedValue] = useState<number | null>(null);
  const [inputValue, setInputValue] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getMaxFailedAttempts()
      .then((res) => {
        if (!active) return;
        setSavedValue(res.maxFailedAttempts);
        setInputValue(String(res.maxFailedAttempts));
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(
          extractApiErrorMessage(
            err,
            "ログイン失敗許容回数の取得に失敗しました。時間をおいて再度お試しください。"
          )
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadCount]);

  const handleRetryLoad = () => {
    setLoading(true);
    setLoadError(null);
    setReloadCount((count) => count + 1);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const trimmed = inputValue.trim();
    if (!trimmed) {
      setSaveError("ログイン失敗許容回数を入力してください。");
      setStatusMessage(null);
      inputRef.current?.focus();
      return;
    }

    if (!/^\d+$/.test(trimmed)) {
      setSaveError("1以上の整数を入力してください。");
      setStatusMessage(null);
      inputRef.current?.focus();
      return;
    }

    const parsed = Number(trimmed);
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
      setSaveError("1以上の整数を入力してください。");
      setStatusMessage(null);
      inputRef.current?.focus();
      return;
    }

    setSaving(true);
    setSaveError(null);
    setStatusMessage(null);

    try {
      const res = await updateMaxFailedAttempts(parsed);
      setSavedValue(res.maxFailedAttempts);
      setInputValue(String(res.maxFailedAttempts));
      setStatusMessage(res.message || "ログイン失敗許容回数を変更しました。");
    } catch (err: unknown) {
      setSaveError(
        extractApiErrorMessage(
          err,
          "ログイン失敗許容回数の変更に失敗しました。時間をおいて再度お試しください。"
        )
      );
      inputRef.current?.focus();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="shrink-0">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <CardTitle>セキュリティ設定</CardTitle>
        {savedValue !== null && (
          <Badge variant="primary" className="tabular-nums">
            現在の設定: {savedValue}回
          </Badge>
        )}
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {statusMessage && (
          <p
            role="status"
            aria-live="polite"
            className="rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-sm text-success"
          >
            {statusMessage}
          </p>
        )}

        {loading ? (
          <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Spinner label="セキュリティ設定を読み込み中" />
            <span>設定を読み込み中...</span>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="flex flex-col items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-sm text-destructive">{loadError}</p>
            <Button type="button" variant="outline" size="sm" onClick={handleRetryLoad}>
              再読み込み
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex flex-col gap-1.5 sm:max-w-xs">
                <label htmlFor={inputId} className="text-sm font-medium text-foreground">
                  ログイン失敗許容回数{" "}
                  <span className="text-destructive" aria-hidden="true">
                    *
                  </span>
                </label>
                <div className="flex items-center gap-2">
                  <Input
                    ref={inputRef}
                    id={inputId}
                    name="maxFailedAttempts"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    required
                    value={inputValue}
                    disabled={saving}
                    aria-invalid={saveError ? "true" : undefined}
                    aria-describedby={saveError ? `${helpId} ${errorId}` : helpId}
                    onChange={(e) => {
                      setInputValue(e.target.value);
                      if (saveError) setSaveError(null);
                      if (statusMessage) setStatusMessage(null);
                    }}
                    className="w-28 tabular-nums"
                  />
                  <span className="text-sm text-foreground">回</span>
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                isLoading={saving}
                disabled={saving}
                className="w-full shrink-0 sm:w-auto sm:min-w-[110px]"
              >
                保存
              </Button>
            </div>

            <p id={helpId} className="text-xs text-muted-foreground">
              連続してこの回数ログインに失敗すると、アカウントが自動的にロックされます。（初期値:
              5回）
            </p>

            {saveError && (
              <p id={errorId} role="alert" className="text-sm text-destructive">
                {saveError}
              </p>
            )}
          </form>
        )}
      </CardContent>
    </Card>
  );
}
