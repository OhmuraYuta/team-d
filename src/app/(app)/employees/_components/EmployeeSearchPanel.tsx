"use client";
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { searchEmployees } from "@/lib/api";
import type { EmployeeSearchParams, EmployeeSummary } from "@/lib/types";
import { LoadingOverlay } from "@/components/ui";
import {
  EMPTY_SEARCH_FORM,
  Pagination,
  SearchField,
  SearchSelect,
  SearchTextInput,
  SkillTags,
  toSearchParams,
  useSearchMasters,
  type SearchFormState,
} from "@/components/employee-search";
import { cn } from "@/lib/utils";

/** 1ページの表示件数（Figma: 10行） */
const LIMIT = 10;

/** パネル内の入力部品の文字サイズ（Figma: ラベル16px / 入力12px） */
const fieldProps = { labelClassName: "text-base leading-5", gapClassName: "gap-0.5" };
const inputClass = "text-xs";

/**
 * パネル内のボタン（Figma: 高さ35px / 16px Bold）。
 * 共通の Button は font-medium を持ち、cn では font-bold で上書きできないため専用に定義する。
 */
const buttonClass =
  "flex h-[35px] items-center justify-center rounded-lg bg-primary text-base font-bold text-primary-foreground hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none";

/**
 * 社員検索パネル（Figma「06-01 社員情報詳細」左側）。
 * 姓・名は常に表示し、それ以外は「他の条件で絞り込む」で開く。下に検索結果の一覧とページ送り。
 */
export function EmployeeSearchPanel({ selectedId }: { selectedId: string | null }) {
  const router = useRouter();
  const [form, setForm] = useState<SearchFormState>(EMPTY_SEARCH_FORM);
  const [expanded, setExpanded] = useState(false);
  const [params, setParams] = useState<EmployeeSearchParams>({});
  const [page, setPage] = useState(1);
  const [results, setResults] = useState<EmployeeSummary[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const { departments, locations, positions } = useSearchMasters();

  const runSearch = useCallback(async (searchParams: EmployeeSearchParams, nextPage: number) => {
    setLoading(true);
    try {
      const res = await searchEmployees({ ...searchParams, page: nextPage, limit: LIMIT });
      setResults(res.results);
      setTotalCount(res.totalCount);
    } catch {
      setResults([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, []);

  // 初回表示 + 条件・ページの変更時に検索する（トップ画面と同じ理由でルールを無効化）
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void runSearch(params, page);
  }, [params, page, runSearch]);

  const update = (key: keyof SearchFormState, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setPage(1);
    setParams(toSearchParams(form));
    setExpanded(false); // 条件を閉じて結果を見せる
  };

  const handleClear = () => {
    setForm(EMPTY_SEARCH_FORM);
    setPage(1);
    setParams({});
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / LIMIT));
  // 実APIが page / limit を無視して全件返す場合に備え、クライアント側でも切り出す
  const rows = results.length > LIMIT ? results.slice((page - 1) * LIMIT, page * LIMIT) : results;

  const text = (key: keyof SearchFormState, label: string, placeholder: string, wide = false) => (
    <SearchField label={label} className={cn(wide && "col-span-2")} {...fieldProps}>
      <SearchTextInput
        value={form[key]}
        onChange={(v) => update(key, v)}
        placeholder={placeholder}
        className={inputClass}
      />
    </SearchField>
  );

  const select = (key: keyof SearchFormState, label: string, options: typeof departments) => (
    <SearchField label={label} {...fieldProps}>
      <SearchSelect
        value={form[key]}
        onChange={(v) => update(key, v)}
        options={options}
        className={inputClass}
      />
    </SearchField>
  );

  return (
    <section className="xl:flex xl:h-full xl:flex-col">
      <h2 className="mb-2.5 shrink-0 text-base">社員検索</h2>
      <div className="overflow-hidden rounded-lg border border-input bg-card shadow-card xl:flex xl:min-h-0 xl:flex-1 xl:flex-col">
        {/* 条件を開いている間は余白を詰めて画面内に収める。ボタンは入力欄のすぐ下に置き、
            収まらない低い画面では入力欄だけが縮んでスクロールする（ボタンは常に見える） */}
        <form
          onSubmit={handleSubmit}
          className={cn("flex shrink-0 flex-col", expanded && "xl:min-h-0 xl:flex-1")}
        >
          <div className={cn("px-6", expanded ? "pt-4 xl:min-h-0 xl:overflow-y-auto" : "pt-5")}>
            <div
              className={cn(
                "grid grid-cols-2 gap-x-10 xl:gap-x-6 2xl:gap-x-10",
                expanded ? "gap-y-2.5" : "gap-y-4.5"
              )}
            >
              {text("lastName", "姓", "例) 山田")}
              {text("firstName", "名", "例) 太郎")}
              {expanded && (
                <>
                  {text("employeeId", "社員ID", "例) E00000")}
                  {select("departmentId", "部署", departments)}
                  {select("locationId", "拠点", locations)}
                  {text("credential", "資格", "例) 基本情報技術者試験")}
                  {select("positionId", "役職", positions)}
                  {text("skill", "スキル", "例) Java、 Python")}
                  {text("email", "社内メール", "例) taro.yamaga@company.co.jp", true)}
                  {text("experience", "業務経験", "例) 要件定義、設計", true)}
                  {text("hobby", "趣味情報", "例) ランニング、旅行", true)}
                  {text(
                    "project",
                    "過去担当プロジェクト",
                    "例) 基幹システム刷新プロジェクト",
                    true
                  )}
                </>
              )}
            </div>
          </div>

          <div className={cn("shrink-0 px-6", expanded ? "pt-4 pb-4" : "pb-[22px]")}>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className={cn(buttonClass, "relative w-full", !expanded && "mt-8")}
            >
              <img
                src="/images/icons/chevron-down-white.svg"
                alt=""
                width={13}
                height={8}
                className={cn("absolute left-[18%] transition-transform", expanded && "rotate-180")}
              />
              {expanded ? "条件を閉じる" : "他の条件で絞り込む"}
            </button>

            <div className={cn("grid grid-cols-2 gap-x-10", expanded ? "mt-3" : "mt-[34px]")}>
              <button type="submit" className={buttonClass}>
                検索
              </button>
              <button type="button" onClick={handleClear} className={buttonClass}>
                クリア
              </button>
            </div>
          </div>
        </form>

        {/* 検索結果。条件を開いている間はフォームだけを表示する（Figma 06-01-02）。
            PCは一覧部分だけを縦スクロール、列が多いため横スクロールも可 */}
        {!expanded && (
          <>
            <div className="border-t border-input xl:min-h-0 xl:flex-1 xl:overflow-y-auto">
              <div className="overflow-x-auto">
                <table className="w-max min-w-full border-collapse">
                  <thead>
                    <tr className="h-[45px] border-b border-input bg-skill-bg text-left text-sm">
                      <Th className="w-[90px] pl-[18px]">社員ID</Th>
                      <Th className="w-[150px]">氏名</Th>
                      <Th className="w-[120px]">部署</Th>
                      <Th className="w-[80px]">役職</Th>
                      <Th className="w-[100px]">拠点</Th>
                      <Th className="w-[330px]">主なスキル</Th>
                      <Th className="w-[230px] pr-[18px]">資格</Th>
                    </tr>
                  </thead>
                  {!loading && (
                    <tbody>
                      {rows.map((e) => (
                        <tr
                          key={e.id}
                          onClick={() => router.push(`/employees/${e.id}`)}
                          aria-current={e.id === selectedId ? "page" : undefined}
                          className={cn(
                            "h-[60px] cursor-pointer border-b border-input text-xs hover:bg-muted",
                            e.id === selectedId && "bg-skill-bg/60"
                          )}
                        >
                          <Td className="pl-[18px]">{e.employeeId}</Td>
                          <Td>
                            <Link
                              href={`/employees/${e.id}`}
                              onClick={(ev) => ev.stopPropagation()}
                              className="flex items-center gap-[5px] hover:underline"
                            >
                              <span
                                className="h-[43px] w-[50px] shrink-0 rounded-[5px] bg-[#d9d9d9]"
                                aria-hidden
                              />
                              <span className="whitespace-nowrap">
                                {e.lastName}　{e.firstName}
                              </span>
                            </Link>
                          </Td>
                          <Td className="text-[10px] whitespace-pre-line">{e.department || "-"}</Td>
                          <Td>{e.position || "-"}</Td>
                          <Td>{e.location || "-"}</Td>
                          <Td>
                            <SkillTags skills={e.skills} />
                          </Td>
                          <Td className="pr-[18px] text-[10px] leading-relaxed">
                            {(e.credentials ?? []).length === 0
                              ? "-"
                              : (e.credentials ?? []).map((c) => <div key={c}>{c}</div>)}
                          </Td>
                        </tr>
                      ))}
                    </tbody>
                  )}
                </table>
              </div>
              {loading ? (
                <LoadingOverlay label="検索中" />
              ) : rows.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-muted-foreground">
                  条件に一致する社員が見つかりませんでした。
                </p>
              ) : null}
            </div>

            <div className="flex h-[45px] shrink-0 items-center justify-center">
              <Pagination page={page} totalPages={totalPages} onChange={setPage} />
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function Th({ children, className }: { children: React.ReactNode; className?: string }) {
  return <th className={cn("px-2 font-normal whitespace-nowrap", className)}>{children}</th>;
}

function Td({ children, className }: { children: React.ReactNode; className?: string }) {
  return <td className={cn("px-2 align-middle", className)}>{children}</td>;
}
