"use client";

import { useState } from "react";
import type { EmployeeSearchParams } from "@/lib/types";
import { Button } from "@/components/ui";
import {
  SearchField as Field,
  SearchMultiSelect as MultiSelect,
  SearchSelect as Select,
  SearchTextInput as TextInput,
} from "./form-fields";
import { EMPTY_SEARCH_FORM, toSearchParams, type SearchFormState } from "./search-form";
import { useSearchMasters } from "./use-search-masters";
import { cn } from "@/lib/utils";

interface SearchConditionsProps {
  onSearch: (params: EmployeeSearchParams) => void;
  /**
   * 入力欄に入れる値（URLから復元した検索条件など）。
   * 値（参照）が変わったときだけ入力欄を置き換える。それ以外は入力中の内容を保つ。
   */
  values?: SearchFormState;
}

/**
 * 検索項目の幅（PC = lg以上）。Figma PC版の幅に比例させて伸縮する。
 * basis = Figma幅の8割、grow = Figma幅 にすることで、どの画面幅でも比率を保つ。
 *   姓・名・社員ID 100px < 部署・拠点・役職 145px < 社内メール 230px
 */
const W = {
  s: "lg:basis-[80px] lg:grow-[100]",
  m: "lg:basis-[116px] lg:grow-[145]",
  l: "lg:basis-[184px] lg:grow-[230]",
  experience: "lg:basis-[173px] lg:grow-[216]",
  project: "lg:basis-[184px] lg:grow-[230]",
  skill: "lg:basis-[123px] lg:grow-[154]",
  credential: "lg:basis-[186px] lg:grow-[232]",
  hobby: "lg:basis-[184px] lg:grow-[230]",
};

/** 1行分のレイアウト。タブレットは2列、PCは幅比率つきの横並び */
const ROW = "grid gap-y-2.5 sm:grid-cols-2 sm:gap-x-5 sm:gap-y-4 lg:flex lg:flex-wrap";

/**
 * スマホ（Figma 04-01）: 姓〜役職は2列（間隔40px）、社内メール以降は1列で幅230px。
 * 縦の間隔は10px。
 */
const ROW_PAIRED = cn(ROW, "grid-cols-2 gap-x-10");
const ROW_SINGLE = cn(ROW, "grid-cols-1 max-sm:max-w-[230px]");
const SINGLE_IN_PAIRED = "col-span-2 max-sm:max-w-[230px] sm:col-span-1";

/**
 * 検索条件フォーム（Figmaデザイン準拠、折りたたみ可能）。
 * 部署・拠点・役職・業務経験・過去担当プロジェクト・スキル・資格はマスタAPIから選択肢を取得する。
 */
export function SearchConditions({ onSearch, values }: SearchConditionsProps) {
  const [open, setOpen] = useState(true);
  const [form, setForm] = useState<SearchFormState>(values ?? EMPTY_SEARCH_FORM);
  // 外から値が変わったら（メニューの「ホーム」で条件なしに戻った等）入力欄も合わせる
  const [syncedValues, setSyncedValues] = useState(values);
  if (values !== syncedValues) {
    setSyncedValues(values);
    setForm(values ?? EMPTY_SEARCH_FORM);
  }
  const { departments, locations, positions, skills, credentials, experiences, projects } =
    useSearchMasters();

  const update = <K extends keyof SearchFormState>(key: K, value: SearchFormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleSearch = () => {
    onSearch(toSearchParams(form));
  };

  const handleClear = () => {
    setForm(EMPTY_SEARCH_FORM);
    onSearch({});
  };

  return (
    <section className="rounded-lg border border-input bg-card shadow-card">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-1 items-center gap-3 lg:flex-none">
          <h2 className="text-base whitespace-nowrap">検索条件</h2>
          {/* スマホはヘッダーにボタンを置く（Figma準拠） */}
          <div className="flex flex-1 justify-end gap-2 lg:hidden">
            <Button size="sm" onClick={handleSearch} className="min-w-[96px] font-bold">
              検索する
            </Button>
            <Button size="sm" onClick={handleClear} className="min-w-[96px] font-bold">
              クリア
            </Button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? "検索条件を閉じる" : "検索条件を開く"}
          className="flex size-8 items-center justify-center text-muted-foreground"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/icons/caret-down.svg"
            alt=""
            width={12}
            height={12}
            className={cn("size-3 transition-transform", open && "rotate-180")}
          />
        </button>
      </div>

      {open && (
        <div className="border-t border-input px-4 py-4">
          <div className="flex flex-col gap-2.5 sm:gap-4">
            <div className={ROW_PAIRED}>
              <Field label="姓" className={W.s}>
                <TextInput
                  value={form.lastName}
                  onEnter={handleSearch}
                  onChange={(v) => update("lastName", v)}
                  placeholder="例) 山田"
                />
              </Field>
              <Field label="名" className={W.s}>
                <TextInput
                  value={form.firstName}
                  onEnter={handleSearch}
                  onChange={(v) => update("firstName", v)}
                  placeholder="例) 太郎"
                />
              </Field>
              <Field label="社員ID" className={W.s}>
                <TextInput
                  value={form.employeeId}
                  onEnter={handleSearch}
                  onChange={(v) => update("employeeId", v)}
                  placeholder="例) E00000"
                />
              </Field>
              <Field label="部署" className={W.m}>
                <Select
                  value={form.departmentId}
                  onEnter={handleSearch}
                  onChange={(v) => update("departmentId", v)}
                  options={departments}
                />
              </Field>
              <Field label="拠点" className={W.m}>
                <Select
                  value={form.locationId}
                  onEnter={handleSearch}
                  onChange={(v) => update("locationId", v)}
                  options={locations}
                />
              </Field>
              <Field label="役職" className={W.m}>
                <Select
                  value={form.positionId}
                  onEnter={handleSearch}
                  onChange={(v) => update("positionId", v)}
                  options={positions}
                />
              </Field>
              <Field label="社内メール" className={cn(SINGLE_IN_PAIRED, W.l)}>
                <TextInput
                  value={form.email}
                  onEnter={handleSearch}
                  onChange={(v) => update("email", v)}
                  placeholder="例) taro.yamaga@company.co.jp"
                />
              </Field>
            </div>
            <div className={ROW_SINGLE}>
              <MultiSelect
                label="業務経験"
                values={form.experience}
                onChange={(v) => update("experience", v)}
                options={experiences}
                searchPlaceholder="業務経験を検索..."
                className={W.experience}
              />
              <MultiSelect
                label="過去担当プロジェクト"
                values={form.project}
                onChange={(v) => update("project", v)}
                options={projects}
                searchPlaceholder="プロジェクトを検索..."
                className={W.project}
              />
              <MultiSelect
                label="スキル"
                values={form.skill}
                onChange={(v) => update("skill", v)}
                options={skills}
                searchPlaceholder="スキルを検索..."
                className={W.skill}
              />
              <MultiSelect
                label="資格"
                values={form.credential}
                onChange={(v) => update("credential", v)}
                options={credentials}
                searchPlaceholder="資格を検索..."
                className={W.credential}
              />
              <Field label="趣味情報" className={W.hobby}>
                <TextInput
                  value={form.hobby}
                  onEnter={handleSearch}
                  onChange={(v) => update("hobby", v)}
                  placeholder="例) ランニング、旅行"
                />
              </Field>
            </div>
          </div>

          {/* PCは下部にボタン */}
          <div className="mt-5 hidden justify-end gap-3 lg:flex">
            <Button onClick={handleClear} variant="outline" className="min-w-[120px] font-bold">
              クリア
            </Button>
            <Button onClick={handleSearch} className="min-w-[120px] font-bold shadow-card">
              検索する
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
