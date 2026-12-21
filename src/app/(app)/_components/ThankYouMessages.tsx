"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { getEmployee, getLatestMessages } from "@/lib/api";
import type { ThankYouMessage } from "@/lib/types";
import { Spinner } from "@/components/ui";
import { cn } from "@/lib/utils";

/**
 * ありがとうメッセージ（AI_SPECIFICATION.md 5.2 / Figmaデザイン準拠）。
 * PC: 最新5件を横並びのセルで表示。スマホ: 1件ずつ横にスライドで切り替え + ドットインジケータ。
 * 仕様書どおりフェードインのマイクロアニメーションを伴って表示する。
 * 送信者の顔写真を表示し、枠に収まらない長い本文は横に流す。
 * 送った人（写真・名前）と受け取った人の名前は、その人の社員詳細へのリンクにする。
 * 本文はリンクにしない（どちらの人へ行くか分からなくなり、スマホではスワイプ中の誤タップも起きるため）。
 */
/** 表示件数（仕様書 5.2: 最新5件） */
const MAX_MESSAGES = 5;

export function ThankYouMessages() {
  const [messages, setMessages] = useState<ThankYouMessage[] | null>(null);
  const [current, setCurrent] = useState(0);
  // スマホの横スライド（スクロールスナップ）の枠
  const slidesRef = useRef<HTMLUListElement>(null);
  // 送信者ID → 顔写真URL（APIが senderPhotoUrl を返さない間、社員詳細から取得する）
  const [senderPhotos, setSenderPhotos] = useState<Record<string, string | null>>({});

  useEffect(() => {
    let active = true;
    getLatestMessages()
      .then(async (list) => {
        if (!active) return;
        setMessages(list);
        // 同じ送信者は1回だけ取得する。取得できない（削除済み等）場合は写真なし扱い
        const ids = [
          ...new Set(
            list
              .slice(0, MAX_MESSAGES)
              .filter((m) => m.senderPhotoUrl === undefined)
              .map((m) => m.senderId)
          ),
        ];
        const entries = await Promise.all(
          ids.map((id) =>
            getEmployee(id)
              .then((e) => [id, e?.photoUrl ?? null] as const)
              .catch(() => [id, null] as const)
          )
        );
        if (active) setSenderPhotos(Object.fromEntries(entries));
      })
      .catch(() => {
        if (active) setMessages([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const shown = (messages ?? []).slice(0, MAX_MESSAGES);
  const photoOf = (m: ThankYouMessage) =>
    m.senderPhotoUrl !== undefined ? m.senderPhotoUrl : senderPhotos[m.senderId];

  /** スライド位置から今のメッセージ番号を求め、ドットに反映する */
  const handleSlideScroll = () => {
    const el = slidesRef.current;
    if (!el || el.clientWidth === 0) return;
    const index = Math.round(el.scrollLeft / el.clientWidth);
    setCurrent(Math.min(Math.max(index, 0), shown.length - 1));
  };

  /** ドットのタップで、そのメッセージまでスライドする */
  const slideTo = (index: number) => {
    const el = slidesRef.current;
    if (!el) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: index * el.clientWidth, behavior: reduceMotion ? "auto" : "smooth" });
  };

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
                <MessageCell message={m} photoUrl={photoOf(m)} />
              </li>
            ))}
          </ul>

          {/* スマホ: 横にスライドして1件ずつ切り替え（指に付いて動き、1件分で止まる） + ドット */}
          <div className="border-t border-input lg:hidden">
            <ul
              ref={slidesRef}
              onScroll={handleSlideScroll}
              className="flex snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto overscroll-x-contain [&::-webkit-scrollbar]:hidden"
            >
              {shown.map((m) => (
                <li
                  key={m.id}
                  className="flex h-[64px] w-full shrink-0 animate-fade-in snap-center snap-always items-center gap-5 px-4"
                >
                  <MessageCell message={m} photoUrl={photoOf(m)} />
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-center gap-2 pb-2.5">
              {shown.map((m, i) => (
                <button
                  key={m.id}
                  type="button"
                  aria-label={`${i + 1}件目のメッセージを表示`}
                  aria-current={i === current}
                  onClick={() => slideTo(i)}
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

function MessageCell({
  message,
  photoUrl,
}: {
  message: ThankYouMessage;
  /** undefined = 取得中、null = 写真なし */
  photoUrl: string | null | undefined;
}) {
  return (
    <>
      {/* 写真と名前をまとめて1つのリンクにし、小さい文字でも押しやすくする */}
      <Link
        href={`/employees/${message.senderId}`}
        className="group flex shrink-0 items-center gap-2 rounded-[5px]"
      >
        {/* 幅の狭いPC（xl未満）ではセルが窮屈になるため写真を省略し、名前と本文を優先する */}
        <SenderPhoto src={photoUrl} className="hidden max-lg:block xl:block" />
        <span
          className="block max-w-[5.5em] truncate text-[10px] group-hover:underline"
          title={message.senderName}
        >
          {message.senderName}
        </span>
      </Link>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[10px]" title={`${message.receiverName}へ`}>
          <Link href={`/employees/${message.receiverId}`} className="hover:underline">
            {message.receiverName}
          </Link>
          へ
        </p>
        <MarqueeText text={message.content} className="text-[8px] text-muted-foreground" />
      </div>
    </>
  );
}

/**
 * 送信者の顔写真。検索結果・社員詳細と同じ縦長（5:6）。
 * 取得中・写真なし・読み込み失敗のときはグレーの枠を表示する。
 */
function SenderPhoto({ src, className }: { src: string | null | undefined; className?: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const box = "h-[43px] w-[36px] shrink-0 rounded-[5px]";

  if (!src || failedSrc === src) {
    return <span className={cn(box, "bg-[#d9d9d9]", className)} aria-hidden />;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={36}
      height={43}
      onError={() => setFailedSrc(src)}
      className={cn(box, "border border-input object-cover", className)}
    />
  );
}

/** 横に流す速さ（px/秒）、流す前に止める時間、最初に戻るときのフェードイン時間（ミリ秒） */
const MARQUEE_SPEED = 20;
const MARQUEE_PAUSE_MS = 1500;
const MARQUEE_FADE_MS = 400;

/**
 * 枠に収まらないときだけ横に流す1行テキスト。
 * 文の頭を左端にそろえて少し止め → 文の最後が左端から消えるまで流し → 最初の位置にフェードインで戻る、を繰り返す。
 * 収まるときは止まったまま表示する。マウスを乗せると止まる。
 * 「視差効果を減らす」設定の人には流さず、末尾を「…」で省略する。
 * 止める・流す・戻る時間が文章の長さで変わるため、CSSではなく Web Animations API で動かす。
 */
function MarqueeText({ text, className }: { text: string; className?: string }) {
  const boxRef = useRef<HTMLSpanElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const trackRef = useRef<HTMLSpanElement>(null);
  const animationRef = useRef<Animation | null>(null);
  // 文章の幅。枠に収まるときは 0（流さない）
  const [overflowWidth, setOverflowWidth] = useState(0);

  useEffect(() => {
    const box = boxRef.current;
    const measure = measureRef.current;
    if (!box || !measure) return;
    const check = () => {
      const width = measure.scrollWidth;
      setOverflowWidth(width > box.clientWidth ? width : 0);
    };
    check();
    // 画面幅の変更・フォントの読み込み完了で幅が変わったら測り直す
    const observer = new ResizeObserver(check);
    observer.observe(box);
    observer.observe(measure);
    return () => observer.disconnect();
  }, [text]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || overflowWidth === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const scrollMs = (overflowWidth / MARQUEE_SPEED) * 1000;
    const total = MARQUEE_PAUSE_MS + scrollMs + MARQUEE_FADE_MS;
    const scrollStart = MARQUEE_PAUSE_MS / total;
    const scrollEnd = (MARQUEE_PAUSE_MS + scrollMs) / total;
    const animation = track.animate(
      [
        { offset: 0, transform: "translateX(0)", opacity: 1 },
        { offset: scrollStart, transform: "translateX(0)", opacity: 1 },
        { offset: scrollEnd, transform: `translateX(-${overflowWidth}px)`, opacity: 1 },
        // 流し終わったら見えないまま最初の位置に戻し、フェードインする
        { offset: scrollEnd, transform: "translateX(0)", opacity: 0 },
        { offset: 1, transform: "translateX(0)", opacity: 1 },
      ],
      { duration: total, iterations: Infinity, easing: "linear" }
    );
    animationRef.current = animation;
    return () => {
      animation.cancel();
      animationRef.current = null;
    };
  }, [overflowWidth]);

  return (
    <span
      ref={boxRef}
      className={cn("relative block overflow-hidden whitespace-nowrap", className)}
      title={text}
      onMouseEnter={() => animationRef.current?.pause()}
      onMouseLeave={() => animationRef.current?.play()}
    >
      {/* 幅を測るための見えないコピー */}
      <span ref={measureRef} aria-hidden className="invisible absolute">
        {text}
      </span>
      {overflowWidth > 0 ? (
        <>
          <span ref={trackRef} className="inline-block motion-reduce:hidden">
            {text}
          </span>
          <span className="hidden truncate motion-reduce:block">{text}</span>
        </>
      ) : (
        <span className="block truncate">{text}</span>
      )}
    </span>
  );
}
