import type { ReactNode } from "react";
import type { MasterItem } from "@/lib/types";
import { cn } from "@/lib/utils";

// 社員検索フォームの入力部品（Figmaデザイン準拠）。
// 画面ごとに文字サイズが違うため、labelClassName / className で調整する。

export function SearchField({
  label,
  children,
  className,
  labelClassName = "text-xs",
  gapClassName = "gap-2.5",
}: {
  label: string;
  children: ReactNode;
  className?: string;
  labelClassName?: string;
  /** ラベルと入力欄の間隔（cn はクラスを上書きしないため別指定にする） */
  gapClassName?: string;
}) {
  return (
    <label className={cn("flex flex-col", gapClassName, className)}>
      <span className={labelClassName}>{label}</span>
      {children}
    </label>
  );
}

const control =
  "w-full rounded-lg border border-input px-2.5 py-2.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export function SearchTextInput({
  value,
  onChange,
  placeholder,
  className = "text-[10px]",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  className?: string;
}) {
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={cn(control, "placeholder:text-black/50", className)}
    />
  );
}

export function SearchSelect({
  value,
  onChange,
  options,
  className = "text-[10px]",
}: {
  value: string;
  onChange: (v: string) => void;
  options: MasterItem[];
  className?: string;
}) {
  return (
    // ブラウザ標準の矢印は幅を取り、狭い欄で文字が欠けるため使わない。
    // 代わりに Figma 書き出しの CaretDown を右端に重ね、その分だけ右の余白を確保する。
    <span className="relative block">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(control, "appearance-none bg-transparent pr-6", className)}
      >
        <option value="">選択してください</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/icons/caret-down.svg"
        alt=""
        width={10}
        height={10}
        className="pointer-events-none absolute top-1/2 right-2.5 size-2.5 -translate-y-1/2"
      />
    </span>
  );
}
