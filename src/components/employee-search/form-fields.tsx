"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Combobox } from "@base-ui/react/combobox";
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
  onEnter,
  className = "text-[10px]",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  /** Enterキーで呼ばれる（検索ボタンを押さずに検索するため） */
  onEnter?: () => void;
  className?: string;
}) {
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        // 日本語入力の変換確定のEnterでは検索しない（Safariは isComposing が false になるため keyCode 229 も見る）
        if (e.key !== "Enter" || e.nativeEvent.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        onEnter?.();
      }}
      placeholder={placeholder}
      className={cn(control, "placeholder:text-black/50", className)}
    />
  );
}

export function SearchSelect({
  value,
  onChange,
  options,
  onEnter,
  className = "text-[10px]",
}: {
  value: string;
  onChange: (v: string) => void;
  options: MasterItem[];
  /** 選択後にEnterキーで呼ばれる（検索ボタンを押さずに検索するため） */
  onEnter?: () => void;
  className?: string;
}) {
  return (
    // ブラウザ標準の矢印は幅を取り、狭い欄で文字が欠けるため使わない。
    // 代わりに Figma 書き出しの CaretDown を右端に重ね、その分だけ右の余白を確保する。
    <span className="relative block">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          onEnter?.();
        }}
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

export interface SearchMultiSelectProps {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  options: MasterItem[];
  placeholder?: string;
  searchPlaceholder?: string;
  className?: string;
  controlClassName?: string;
  labelClassName?: string;
  gapClassName?: string;
  /** 選択件数表示の末尾テキスト（検索画面では「（AND検索）」、登録フォームでは空文字など） */
  selectionSummarySuffix?: string;
}

/**
 * 検索ボックス付きの複数選択ドロップダウン（@base-ui/react/combobox Input-inside-Popup パターン）。
 * 業務経験・過去担当プロジェクト・スキル・資格のAND条件検索に使用する。
 */
export function SearchMultiSelect({
  label,
  values,
  onChange,
  options,
  placeholder = "選択してください",
  searchPlaceholder = "キーワードで絞り込み...",
  className,
  controlClassName = "text-[10px]",
  labelClassName = "text-xs",
  gapClassName = "gap-2.5",
  selectionSummarySuffix = "（AND検索）",
}: SearchMultiSelectProps) {
  const [inputValue, setInputValue] = useState("");

  const selectedItems = useMemo(() => {
    const byId = new Map(options.map((item) => [item.id, item]));
    return values
      .map((id) => byId.get(id))
      .filter((item): item is MasterItem => item !== undefined);
  }, [options, values]);

  const summaryText =
    selectedItems.length > 0
      ? selectedItems.map((item) => item.name).join("、")
      : values.length > 0
        ? `${values.length}件選択中`
        : "";

  return (
    <Combobox.Root<MasterItem, true>
      multiple
      items={options}
      value={selectedItems}
      onValueChange={(nextItems) => onChange(nextItems.map((item) => item.id))}
      inputValue={inputValue}
      onInputValueChange={(next) => setInputValue(next)}
      onOpenChange={(open) => {
        if (!open) setInputValue("");
      }}
      itemToStringLabel={(item) => item.name}
      itemToStringValue={(item) => item.id}
      isItemEqualToValue={(item, selected) => item.id === selected.id}
    >
      <div className={cn("flex min-w-0 flex-col", gapClassName, className)}>
        <Combobox.Label className={labelClassName}>{label}</Combobox.Label>
        <Combobox.Trigger
          title={summaryText || placeholder}
          className={cn(
            control,
            "group relative flex items-center justify-between gap-1 bg-transparent pr-6 text-left",
            controlClassName
          )}
        >
          <span className={cn("min-w-0 flex-1 truncate", !summaryText && "text-black/50")}>
            {summaryText || placeholder}
          </span>
          {selectedItems.length > 1 && (
            <span className="shrink-0 rounded bg-skill-bg px-1 py-0.5 text-[10px] leading-none font-bold text-skill-text">
              {selectedItems.length}
            </span>
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/icons/caret-down.svg"
            alt=""
            width={10}
            height={10}
            className="pointer-events-none absolute top-1/2 right-2.5 size-2.5 -translate-y-1/2 transition-transform group-data-[popup-open]:rotate-180"
          />
        </Combobox.Trigger>
      </div>

      <Combobox.Portal>
        <Combobox.Positioner
          side="bottom"
          align="start"
          sideOffset={4}
          className="z-50 outline-none"
        >
          <Combobox.Popup className="w-(--anchor-width) max-w-[320px] min-w-[220px] overflow-hidden rounded-lg border border-input bg-card shadow-card">
            <div className="border-b border-border p-2">
              <Combobox.Input
                placeholder={searchPlaceholder}
                aria-label={`${label}を検索`}
                className="w-full rounded-sm border border-input bg-card px-2.5 py-1.5 text-xs placeholder:text-black/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              />
              {values.length > 0 && (
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>
                    {values.length}件選択中{selectionSummarySuffix}
                  </span>
                  <button
                    type="button"
                    onClick={() => onChange([])}
                    className="font-medium text-primary hover:underline"
                  >
                    選択解除
                  </button>
                </div>
              )}
            </div>

            <Combobox.Empty className="px-3 py-3 text-center text-xs text-muted-foreground empty:p-0">
              該当する項目がありません
            </Combobox.Empty>

            <Combobox.List className="max-h-56 overflow-y-auto p-1">
              {(item: MasterItem) => (
                <Combobox.Item
                  key={item.id}
                  value={item}
                  className="group flex cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-xs text-foreground select-none data-[highlighted]:bg-skill-bg data-[highlighted]:text-skill-text"
                >
                  <span
                    aria-hidden
                    className="flex size-3.5 shrink-0 items-center justify-center rounded-[3px] border border-input bg-card group-data-[selected]:border-primary group-data-[selected]:bg-primary group-data-[selected]:text-primary-foreground"
                  >
                    <Combobox.ItemIndicator>
                      <svg
                        viewBox="0 0 12 12"
                        className="size-2.5 fill-none stroke-current stroke-2"
                      >
                        <path d="M2 6.5 4.5 9 10 3" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </Combobox.ItemIndicator>
                  </span>
                  <span className="min-w-0 flex-1 truncate">{item.name}</span>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
