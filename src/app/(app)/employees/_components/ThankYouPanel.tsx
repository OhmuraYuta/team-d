"use client";
/* eslint-disable @next/next/no-img-element */

import { useState, type FormEvent } from "react";
import { ApiError, sendMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { THANK_YOU_MESSAGE_MAX_LENGTH } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { AccordionToggle } from "./DetailSection";

/**
 * 「ありがとうを伝える」送信フォーム（AI_SPECIFICATION.md 5.3）。
 * 社員ごとの過去メッセージを取得するAPIが無いため、吹き出しにはこの画面で送ったものだけを表示する。
 * PCはプロフィールカードの右側、スマホは開閉できる独立したカード（Figma準拠）。
 */
export function ThankYouPanel({
  receiverId,
  className,
}: {
  receiverId: string;
  className?: string;
}) {
  const { user } = useAuth();
  const [open, setOpen] = useState(true);
  const [content, setContent] = useState("");
  const [sent, setSent] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSelf = Boolean(user && user.id.toLowerCase() === receiverId.toLowerCase());
  const trimmed = content.trim();
  const isOverLimit = trimmed.length > THANK_YOU_MESSAGE_MAX_LENGTH;
  const canSend = !isSelf && !sending && trimmed !== "" && !isOverLimit;
  const displayError = isOverLimit
    ? `メッセージは${THANK_YOU_MESSAGE_MAX_LENGTH}文字以内で入力してください。`
    : error;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isOverLimit) {
      setError(`メッセージは${THANK_YOU_MESSAGE_MAX_LENGTH}文字以内で入力してください。`);
      return;
    }
    if (!canSend) return;
    setSending(true);
    setError(null);
    try {
      await sendMessage({ receiverId, content: trimmed }, user?.id);
      setSent((prev) => [...prev, trimmed]);
      setContent("");
    } catch (err: unknown) {
      if (
        err instanceof ApiError &&
        err.body &&
        typeof err.body === "object" &&
        "message" in err.body &&
        typeof (err.body as { message?: unknown }).message === "string"
      ) {
        setError((err.body as { message: string }).message);
      } else {
        setError("送信できませんでした。時間をおいて再度お試しください。");
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      className={cn(
        "flex flex-col rounded-lg border border-input bg-card p-[9px] md:min-h-[180px]",
        className
      )}
    >
      <div className="flex items-center gap-3 @5xl:hidden">
        <h3 className="flex-1 text-base md:text-2xl">ありがとうメッセージ</h3>
        <AccordionToggle
          open={open}
          onToggle={() => setOpen((v) => !v)}
          label="ありがとうメッセージ"
        />
      </div>

      <ul
        className={cn(
          "flex min-h-[80px] flex-1 flex-col items-end gap-2.5 overflow-y-auto py-2 md:pt-[18px]",
          !open && "hidden md:flex"
        )}
      >
        {sent.map((m, i) => (
          <li
            key={i}
            className="max-w-[238px] animate-fade-in rounded-[10px] bg-skill-bg p-[5px] text-sm break-words whitespace-pre-wrap md:max-w-[182px] md:rounded-[15px] md:p-2.5 md:text-base"
          >
            {m}
          </li>
        ))}
      </ul>

      <form
        onSubmit={handleSubmit}
        className="mt-2 flex items-end gap-2 rounded-[5px] border border-input px-[5px] py-[5px] focus-within:ring-2 focus-within:ring-ring"
      >
        <textarea
          rows={2}
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            if (error) setError(null);
          }}
          disabled={isSelf}
          placeholder={isSelf ? "自分には送信できません" : "ありがとうメッセージを送信"}
          aria-label="ありがとうメッセージ"
          aria-invalid={isOverLimit || Boolean(error)}
          className="min-w-0 flex-1 resize-none bg-transparent text-base leading-snug placeholder:text-black/40 focus:outline-none disabled:cursor-not-allowed"
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label="送信"
          className="shrink-0 pb-0.5 disabled:opacity-40"
        >
          <img src="/images/icons/send.svg" alt="" width={18} height={18} />
        </button>
      </form>
      {(!isSelf || displayError) && (
        <div className="mt-1 flex items-start justify-between gap-2">
          {displayError ? (
            <p role="alert" className="text-xs text-destructive">
              {displayError}
            </p>
          ) : (
            <span />
          )}
          {!isSelf && (
            <span
              className={cn(
                "shrink-0 text-[11px] tabular-nums",
                isOverLimit ? "text-destructive" : "text-muted-foreground"
              )}
            >
              {trimmed.length}/{THANK_YOU_MESSAGE_MAX_LENGTH}
            </span>
          )}
        </div>
      )}
    </section>
  );
}
