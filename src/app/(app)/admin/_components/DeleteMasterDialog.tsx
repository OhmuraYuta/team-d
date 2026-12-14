"use client";

import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui";
import type { MasterItem } from "@/lib/types";

export interface DeleteMasterDialogProps {
  open: boolean;
  masterLabel: string;
  item: MasterItem | null;
  deleting: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: (item: MasterItem) => void;
}

/**
 * マスタ削除確認用のモーダルダイアログ。
 * ネイティブ <dialog> を showModal() で開き、安全な操作（キャンセル）に初期フォーカスを当てる。
 */
export function DeleteMasterDialog({
  open,
  masterLabel,
  item,
  deleting,
  error,
  onClose,
  onConfirm,
}: DeleteMasterDialogProps) {
  if (!open || !item) return null;

  return (
    <DeleteMasterDialogContent
      masterLabel={masterLabel}
      item={item}
      deleting={deleting}
      error={error}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}

function DeleteMasterDialogContent({
  masterLabel,
  item,
  deleting,
  error,
  onClose,
  onConfirm,
}: Omit<DeleteMasterDialogProps, "open" | "item"> & { item: MasterItem }) {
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
            {masterLabel}を削除しますか？
          </h1>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            aria-label="閉じる"
            className="rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        <p id={descriptionId} className="text-sm leading-relaxed text-foreground">
          「<span className="font-semibold break-all">{item.name}</span>」を削除します。
          この操作は取り消せません。なお、社員または座席に使用されている{masterLabel}
          は削除できません。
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
            onClick={() => onConfirm(item)}
          >
            削除する
          </Button>
        </div>
      </div>
    </dialog>
  );
}
