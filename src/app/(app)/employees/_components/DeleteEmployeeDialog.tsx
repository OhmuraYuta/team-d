"use client";

import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui";

export interface DeleteEmployeeDialogProps {
  open: boolean;
  employeeName: string;
  employeeCode: string;
  deleting: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

/**
 * 管理者による社員削除確認用のモーダルダイアログ。
 * ネイティブ <dialog> を showModal() で開き、安全な操作（キャンセル）に初期フォーカスを当てる。
 */
export function DeleteEmployeeDialog({
  open,
  employeeName,
  employeeCode,
  deleting,
  error,
  onClose,
  onConfirm,
}: DeleteEmployeeDialogProps) {
  if (!open) return null;

  return (
    <DeleteEmployeeDialogContent
      employeeName={employeeName}
      employeeCode={employeeCode}
      deleting={deleting}
      error={error}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}

function DeleteEmployeeDialogContent({
  employeeName,
  employeeCode,
  deleting,
  error,
  onClose,
  onConfirm,
}: Omit<DeleteEmployeeDialogProps, "open">) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);
  const titleId = useId();
  const descriptionId = useId();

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

  const isOutsideDialog = (clientX: number, clientY: number) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom
    );
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(e) => {
        e.preventDefault();
        if (!deleting) onClose();
      }}
      onPointerDown={(e) => {
        pressedOutsideRef.current =
          e.target === dialogRef.current && isOutsideDialog(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        const startedOutside = pressedOutsideRef.current;
        pressedOutsideRef.current = false;
        if (
          startedOutside &&
          e.target === dialogRef.current &&
          isOutsideDialog(e.clientX, e.clientY) &&
          !deleting
        ) {
          onClose();
        }
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-input bg-card p-0 text-foreground shadow-card backdrop:bg-black/50"
    >
      <div className="flex flex-col gap-4 p-5 md:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-3">
          <h1 id={titleId} className="text-lg font-semibold text-foreground">
            社員を削除しますか？
          </h1>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            aria-label="閉じる"
            className="min-h-8 min-w-8 rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        <p id={descriptionId} className="text-sm leading-relaxed text-foreground">
          「<span className="font-semibold break-all">{employeeName}</span>（
          <span className="font-medium">{employeeCode}</span>
          ）」を削除します。この操作は取り消せません。この社員のプロフィール・座席の割り当て・関連するありがとうメッセージも削除されます。
        </p>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" autoFocus onClick={onClose} disabled={deleting}>
            キャンセル
          </Button>
          <Button
            type="button"
            variant="destructive"
            isLoading={deleting}
            disabled={deleting}
            onClick={onConfirm}
          >
            削除する
          </Button>
        </div>
      </div>
    </dialog>
  );
}
