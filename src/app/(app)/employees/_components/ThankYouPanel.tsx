"use client";
/* eslint-disable @next/next/no-img-element */

import { useState, type FormEvent } from "react";
import { sendMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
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

  const isSelf = user?.id === receiverId;
  const canSend = !isSelf && !sending && content.trim() !== "";

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSend) return;
    setSending(true);
    setError(null);
    try {
      await sendMessage({ receiverId, content: content.trim() }, user?.id);
      setSent((prev) => [...prev, content.trim()]);
      setContent("");
    } catch {
      setError("送信できませんでした。時間をおいて再度お試しください。");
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
            className="max-w-[238px] animate-fade-in rounded-[10px] bg-skill-bg p-[5px] text-sm break-words md:max-w-[182px] md:rounded-[15px] md:p-2.5 md:text-base"
          >
            {m}
          </li>
        ))}
      </ul>

      <form
        onSubmit={handleSubmit}
        className="mt-2 flex items-center gap-2 rounded-[5px] border border-input px-[5px] py-[3px] focus-within:ring-2 focus-within:ring-ring"
      >
        <input
          type="text"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          disabled={isSelf}
          placeholder={isSelf ? "自分には送信できません" : "ありがとうメッセージを送信"}
          aria-label="ありがとうメッセージ"
          className="min-w-0 flex-1 bg-transparent text-base placeholder:text-black/40 focus:outline-none disabled:cursor-not-allowed"
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label="送信"
          className="shrink-0 disabled:opacity-40"
        >
          <img src="/images/icons/send.svg" alt="" width={18} height={18} />
        </button>
      </form>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </section>
  );
}
