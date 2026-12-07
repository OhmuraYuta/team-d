"use client";

import { useEffect, useState } from "react";
import { getLatestMessages } from "@/lib/api";
import type { ThankYouMessage } from "@/lib/types";
import { Spinner } from "@/components/ui";
import { cn } from "@/lib/utils";

/**
 * ありがとうメッセージ（AI_SPECIFICATION.md 5.2 / Figmaデザイン準拠）。
 * PC: 最新5件を横並びのセルで表示。スマホ: 1件ずつ + ドットインジケータ。
 * 仕様書どおりフェードインのマイクロアニメーションを伴って表示する。
 */
/** 表示件数（仕様書 5.2: 最新5件） */
const MAX_MESSAGES = 5;

export function ThankYouMessages() {
  const [messages, setMessages] = useState<ThankYouMessage[] | null>(null);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    let active = true;
    getLatestMessages()
      .then((list) => {
        if (active) setMessages(list);
      })
      .catch(() => {
        if (active) setMessages([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const shown = (messages ?? []).slice(0, MAX_MESSAGES);

  return (
    <section className="rounded-lg border border-input bg-card shadow-card">
      <div className="flex items-center justify-between px-3 py-2.5">
        <h2 className="text-base">ありがとうメッセージ</h2>
        {/* 実際に表示している件数（最大5件）。読み込み中は出さない */}
        {messages !== null && <span className="text-xs">表示件数：{shown.length}件</span>}
      </div>

      {messages === null ? (
        <div className="flex h-[52px] items-center justify-center border-t border-input">
          <Spinner className="size-5" label="メッセージを読み込み中" />
        </div>
      ) : messages.length === 0 ? (
        <p className="border-t border-input px-3 py-4 text-xs text-muted-foreground">
          まだメッセージがありません。
        </p>
      ) : (
        <>
          {/* PC: 横並び */}
          <ul className="hidden grid-cols-5 border-t border-input lg:grid">
            {shown.map((m) => (
              <li
                key={m.id}
                className="flex h-[52px] min-w-0 animate-fade-in items-center gap-3 overflow-hidden border-r border-input px-3 last:border-r-0"
              >
                <MessageCell message={m} />
              </li>
            ))}
          </ul>

          {/* スマホ: 1件ずつ + ドット */}
          <div className="border-t border-input lg:hidden">
            <div
              className="flex h-[64px] animate-fade-in items-center gap-5 px-4"
              key={shown[current]?.id}
            >
              <MessageCell message={shown[current]} />
            </div>
            <div className="flex items-center justify-center gap-2 pb-2.5">
              {shown.map((m, i) => (
                <button
                  key={m.id}
                  type="button"
                  aria-label={`${i + 1}件目のメッセージを表示`}
                  aria-current={i === current}
                  onClick={() => setCurrent(i)}
                  className={cn(
                    "size-2 rounded-full transition",
                    i === current ? "bg-primary" : "bg-input"
                  )}
                />
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function MessageCell({ message }: { message: ThankYouMessage }) {
  return (
    <>
      <div className="flex shrink-0 items-center gap-2">
        {/* 幅の狭いPC（xl未満）ではセルが窮屈になるためアバターを省略し、名前と本文を優先する */}
        <span
          className="hidden h-[43px] w-[50px] shrink-0 rounded-[5px] bg-[#d9d9d9] max-lg:block xl:block"
          aria-hidden
        />
        <span className="block max-w-[5.5em] truncate text-[10px]" title={message.senderName}>
          {message.senderName}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[10px]" title={`${message.receiverName}へ`}>
          {message.receiverName}へ
        </p>
        <p className="truncate text-[8px] text-muted-foreground" title={message.content}>
          {message.content}
        </p>
      </div>
    </>
  );
}
