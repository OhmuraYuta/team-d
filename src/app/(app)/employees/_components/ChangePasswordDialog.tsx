"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ApiError, changeMyPassword, changeUserPassword } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, validateNewPassword } from "@/lib/password";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";

export interface ChangePasswordDialogProps {
  open: boolean;
  mode: "self" | "admin";
  targetEmployee: {
    id: string;
    employeeId: string;
    name: string;
  };
  onClose: () => void;
  onSaved: (message: string) => void;
}

type FieldKey = "currentPassword" | "newPassword" | "confirmPassword";

/**
 * パスワード変更モーダルダイアログ（AI_SPECIFICATION.md 5.3）。
 * - mode="self": ログイン中ユーザー自身が現在のパスワードを入力して変更（PUT /auth/password）
 * - mode="admin": 管理者が対象社員（自身含む全ユーザー）のパスワードを変更（PUT /admin/users/:id/password）
 */
export function ChangePasswordDialog({
  open,
  mode,
  targetEmployee,
  onClose,
  onSaved,
}: ChangePasswordDialogProps) {
  if (!open) return null;

  return (
    <ChangePasswordModalContent
      mode={mode}
      targetEmployee={targetEmployee}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function ChangePasswordModalContent({
  mode,
  targetEmployee,
  onClose,
  onSaved,
}: Omit<ChangePasswordDialogProps, "open">) {
  const { user } = useAuth();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const backdropPointerDownRef = useRef(false);
  const currentPasswordRef = useRef<HTMLInputElement>(null);
  const newPasswordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);

  const titleId = useId();
  const currentPasswordId = useId();
  const newPasswordId = useId();
  const confirmPasswordId = useId();
  const currentErrorId = useId();
  const newErrorId = useId();
  const confirmErrorId = useId();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      dialog.setAttribute("open", "");
    }
    return () => {
      if (typeof dialog.close === "function" && dialog.open) {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
    };
  }, []);

  const isSelfMode = mode === "self";

  const fieldErrors: Record<FieldKey, string | null> = {
    currentPassword:
      isSelfMode && currentPassword === "" ? "現在のパスワードを入力してください。" : null,
    newPassword:
      validateNewPassword(newPassword) ??
      (isSelfMode && currentPassword !== "" && currentPassword === newPassword
        ? "新しいパスワードは現在のパスワードと異なるものを指定してください。"
        : null),
    confirmPassword:
      confirmPassword === ""
        ? "確認用の新しいパスワードを入力してください。"
        : confirmPassword !== newPassword
          ? "新しいパスワードと確認用パスワードが一致しません。"
          : null,
  };

  const showFieldError = (key: FieldKey): string | null =>
    submitted || touched[key] ? fieldErrors[key] : null;

  const markTouched = (key: FieldKey) => setTouched((prev) => ({ ...prev, [key]: true }));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;

    setSubmitted(true);
    setSubmitError(null);

    const checkOrder: Array<readonly [FieldKey, React.RefObject<HTMLInputElement | null>]> = [
      ...(isSelfMode ? ([["currentPassword", currentPasswordRef]] as const) : []),
      ["newPassword", newPasswordRef],
      ["confirmPassword", confirmPasswordRef],
    ];
    for (const [key, ref] of checkOrder) {
      if (fieldErrors[key]) {
        ref.current?.focus();
        return;
      }
    }

    setSaving(true);
    try {
      const res = isSelfMode
        ? await changeMyPassword({ currentPassword, newPassword }, user?.id)
        : await changeUserPassword(targetEmployee.id, { newPassword });
      onSaved(res.message);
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
        setSubmitError("パスワードの変更に失敗しました。時間をおいて再度お試しください。");
      }
    } finally {
      setSaving(false);
    }
  };

  const currentError = showFieldError("currentPassword");
  const newError = showFieldError("newPassword");
  const confirmError = showFieldError("confirmPassword");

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
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-input bg-card p-0 text-foreground shadow-card backdrop:bg-black/50"
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        className="flex max-h-[90dvh] flex-col gap-4 overflow-y-auto p-5 md:p-6"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border pb-3">
          <div>
            <h2 id={titleId} className="text-lg font-semibold md:text-xl">
              パスワードを変更
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {isSelfMode
                ? `現在のパスワードと新しいパスワード（${PASSWORD_MIN_LENGTH}〜${PASSWORD_MAX_LENGTH}文字）を入力してください。`
                : `${targetEmployee.name}（${targetEmployee.employeeId}）のパスワードを変更します。新しいパスワード（${PASSWORD_MIN_LENGTH}〜${PASSWORD_MAX_LENGTH}文字）を入力してください。`}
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

        {isSelfMode && (
          <PasswordField
            id={currentPasswordId}
            errorId={currentErrorId}
            inputRef={currentPasswordRef}
            label="現在のパスワード"
            value={currentPassword}
            onChange={setCurrentPassword}
            onBlur={() => markTouched("currentPassword")}
            autoComplete="current-password"
            placeholder="現在のパスワードを入力"
            visible={showCurrentPassword}
            onToggleVisible={() => setShowCurrentPassword((v) => !v)}
            disabled={saving}
            error={currentError}
          />
        )}

        <PasswordField
          id={newPasswordId}
          errorId={newErrorId}
          inputRef={newPasswordRef}
          label="新しいパスワード"
          value={newPassword}
          onChange={setNewPassword}
          onBlur={() => markTouched("newPassword")}
          autoComplete="new-password"
          placeholder={`${PASSWORD_MIN_LENGTH}文字以上で入力`}
          visible={showNewPassword}
          onToggleVisible={() => setShowNewPassword((v) => !v)}
          disabled={saving}
          error={newError}
        />

        <PasswordField
          id={confirmPasswordId}
          errorId={confirmErrorId}
          inputRef={confirmPasswordRef}
          label="新しいパスワード（確認）"
          value={confirmPassword}
          onChange={setConfirmPassword}
          onBlur={() => markTouched("confirmPassword")}
          autoComplete="new-password"
          placeholder="新しいパスワードを再入力"
          visible={showConfirmPassword}
          onToggleVisible={() => setShowConfirmPassword((v) => !v)}
          disabled={saving}
          error={confirmError}
        />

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
          <Button type="submit" variant="primary" isLoading={saving} disabled={saving}>
            変更する
          </Button>
        </div>
      </form>
    </dialog>
  );
}

function PasswordField({
  id,
  errorId,
  inputRef,
  label,
  value,
  onChange,
  onBlur,
  autoComplete,
  placeholder,
  visible,
  onToggleVisible,
  disabled,
  error,
}: {
  id: string;
  errorId: string;
  inputRef: React.RefObject<HTMLInputElement | null>;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  autoComplete: "current-password" | "new-password";
  placeholder: string;
  visible: boolean;
  onToggleVisible: () => void;
  disabled: boolean;
  error: string | null;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          autoComplete={autoComplete}
          placeholder={placeholder}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            "w-full rounded-lg border bg-card py-2 pr-14 pl-3 text-sm text-foreground",
            "placeholder:text-muted-foreground",
            "focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            "disabled:cursor-not-allowed disabled:opacity-50",
            error ? "border-destructive" : "border-input"
          )}
        />
        <button
          type="button"
          onClick={onToggleVisible}
          disabled={disabled}
          aria-pressed={visible}
          aria-label={visible ? `${label}を隠す` : `${label}を表示`}
          className="absolute right-2 rounded px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
        >
          {visible ? "隠す" : "表示"}
        </button>
      </div>
      {error && (
        <p id={errorId} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
