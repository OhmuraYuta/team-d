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
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(control, "bg-transparent", className)}
    >
      <option value="">選択してください</option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))}
    </select>
  );
}
