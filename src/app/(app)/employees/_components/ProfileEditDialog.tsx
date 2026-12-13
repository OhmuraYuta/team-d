"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ApiError, updateMyProfile } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";

const MAX_HOBBY_LENGTH = 500;
const MAX_SELF_PR_LENGTH = 1000;

export interface ProfileEditDialogProps {
  open: boolean;
  initialSelfPR: string;
  initialHobbyInfo: string;
  onClose: () => void;
  onSaved: (updated: { selfPR: string; hobbyInfo: string; message: string }) => void;
}

/**
 * ログイン中社員自身の趣味・自己PRを編集するモーダルダイアログ（AI_SPECIFICATION.md 5.3）。
 */
export function ProfileEditDialog({
  open,
  initialSelfPR,
  initialHobbyInfo,
  onClose,
  onSaved,
}: ProfileEditDialogProps) {
  if (!open) return null;

  return (
    <ProfileEditModalContent
      initialSelfPR={initialSelfPR}
      initialHobbyInfo={initialHobbyInfo}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function ProfileEditModalContent({
  initialSelfPR,
  initialHobbyInfo,
  onClose,
  onSaved,
}: Omit<ProfileEditDialogProps, "open">) {
  const { user } = useAuth();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const backdropPointerDownRef = useRef(false);
  const titleId = useId();
  const hobbyId = useId();
  const selfPRId = useId();

  const [hobbyInfo, setHobbyInfo] = useState(initialHobbyInfo);
  const [selfPR, setSelfPR] = useState(initialSelfPR);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (typeof dialog.showModal === "function" && !dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (typeof dialog.close === "function" && dialog.open) {
        dialog.close();
      }
    };
  }, []);

  const trimmedHobbyLength = hobbyInfo.trim().length;
  const trimmedSelfPRLength = selfPR.trim().length;
  const hobbyTooLong = trimmedHobbyLength > MAX_HOBBY_LENGTH;
  const selfPRTooLong = trimmedSelfPRLength > MAX_SELF_PR_LENGTH;
  const hasValidationError = hobbyTooLong || selfPRTooLong;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || hasValidationError) return;

    setSaving(true);
    setSubmitError(null);

    try {
      const res = await updateMyProfile({ hobbyInfo, selfPR }, user?.id);
      onSaved({
        selfPR: res.selfPR,
        hobbyInfo: res.hobbyInfo,
        message: res.message,
      });
    } catch (err: unknown) {
      if (
        err instanceof ApiError &&
        err.body &&
        typeof err.body === "object" &&
        "message" in err.body &&
        typeof (err.body as { message?: unknown }).message === "string"
      ) {
        setSubmitError((err.body as { message: string }).message);
      } else {
        setSubmitError("プロフィールの更新に失敗しました。時間をおいて再度お試しください。");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) onClose();
      }}
      onPointerDown={(e) => {
        backdropPointerDownRef.current = e.target === dialogRef.current;
      }}
      onClick={(e) => {
        const startedOnBackdrop = backdropPointerDownRef.current;
        backdropPointerDownRef.current = false;
        if (startedOnBackdrop && e.target === dialogRef.current && !saving) {
          onClose();
        }
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-xl rounded-lg border border-input bg-card p-0 text-foreground shadow-card backdrop:bg-black/50"
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[90dvh] flex-col gap-4 overflow-y-auto p-5 md:p-6"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border pb-3">
          <div>
            <h2 id={titleId} className="text-lg font-semibold md:text-xl">
              プロフィールを編集
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              趣味と自己PRを更新できます。空欄のまま保存すると未設定になります。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="閉じる"
            className="rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={hobbyId} className="text-sm font-medium text-foreground">
              趣味
            </label>
            <span
              className={cn(
                "text-xs tabular-nums",
                hobbyTooLong ? "font-medium text-destructive" : "text-muted-foreground"
              )}
            >
              {trimmedHobbyLength} / {MAX_HOBBY_LENGTH}
            </span>
          </div>
          <textarea
            id={hobbyId}
            rows={3}
            value={hobbyInfo}
            onChange={(e) => setHobbyInfo(e.target.value)}
            disabled={saving}
            placeholder="例: キャンプ、サイクリング"
            className={cn(
              "w-full rounded-lg border bg-card px-3 py-2 text-sm text-foreground",
              "placeholder:text-muted-foreground",
              "focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              "disabled:cursor-not-allowed disabled:opacity-50",
              hobbyTooLong ? "border-destructive" : "border-input"
            )}
          />
          {hobbyTooLong && (
            <p className="text-xs text-destructive">
              趣味情報は{MAX_HOBBY_LENGTH}文字以内で入力してください。
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={selfPRId} className="text-sm font-medium text-foreground">
              自己PR
            </label>
            <span
              className={cn(
                "text-xs tabular-nums",
                selfPRTooLong ? "font-medium text-destructive" : "text-muted-foreground"
              )}
            >
              {trimmedSelfPRLength} / {MAX_SELF_PR_LENGTH}
            </span>
          </div>
          <textarea
            id={selfPRId}
            rows={6}
            value={selfPR}
            onChange={(e) => setSelfPR(e.target.value)}
            disabled={saving}
            placeholder="例: フルスタックでのシステム開発が得意です。"
            className={cn(
              "w-full rounded-lg border bg-card px-3 py-2 text-sm text-foreground",
              "placeholder:text-muted-foreground",
              "focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              "disabled:cursor-not-allowed disabled:opacity-50",
              selfPRTooLong ? "border-destructive" : "border-input"
            )}
          />
          {selfPRTooLong && (
            <p className="text-xs text-destructive">
              自己PRは{MAX_SELF_PR_LENGTH}文字以内で入力してください。
            </p>
          )}
        </div>

        {submitError && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {submitError}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            キャンセル
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={saving}
            disabled={saving || hasValidationError}
          >
            保存する
          </Button>
        </div>
      </form>
    </dialog>
  );
}
