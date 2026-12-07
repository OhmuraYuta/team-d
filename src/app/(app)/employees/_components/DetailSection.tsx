"use client";
/* eslint-disable @next/next/no-img-element */

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** スマホの開閉ボタン（Figma: 開いているとき上向き、閉じているとき下向き） */
export function AccordionToggle({
  open,
  onToggle,
  label,
}: {
  open: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-label={`${label}を${open ? "閉じる" : "開く"}`}
      className="-m-2 flex size-8 shrink-0 items-center justify-center md:hidden"
    >
      <img
        src="/images/icons/accordion-chevron.svg"
        alt=""
        width={11}
        height={6}
        className={cn("transition-transform", !open && "rotate-180")}
      />
    </button>
  );
}

/**
 * 詳細画面のカード（スキル・資格など）。
 * PC・タブレット（md以上）は常に開いたカード、スマホは見出しをタップして開閉する。
 * 閉じているときは summary（例: 「7件のスキル」）を見出しの右に出す（Figma 06-01-02 スマホ）。
 */
export function DetailSection({
  title,
  summary,
  children,
  className,
}: {
  title: string;
  summary?: string;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(true);

  return (
    <section
      className={cn(
        "rounded-lg border border-input bg-card p-[9px] md:min-h-[275px] md:shadow-card xl:flex xl:min-h-0 xl:flex-col",
        open && "min-h-[180px]",
        className
      )}
    >
      <div className="flex items-center gap-3">
        <h3 className="flex-1 text-base md:text-2xl xl-short:text-xl">{title}</h3>
        {!open && summary && <span className="text-xs md:hidden">{summary}</span>}
        <AccordionToggle open={open} onToggle={() => setOpen((v) => !v)} label={title} />
      </div>
      <div
        className={cn(
          "mt-1.5 text-sm md:mt-5 md:text-base xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl-short:mt-2",
          !open && "hidden md:block"
        )}
      >
        {children}
      </div>
    </section>
  );
}
