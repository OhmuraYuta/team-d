"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import type { EmployeeSummary } from "@/lib/types";
import { LoadingOverlay } from "@/components/ui";
import { PER_PAGE_OPTIONS, Pagination, SkillTags } from "@/components/employee-search";
import { cn } from "@/lib/utils";

interface SearchResultsProps {
  results: EmployeeSummary[];
  totalCount: number;
  loading: boolean;
  page: number;
  perPage: number;
  onPageChange: (page: number) => void;
  onPerPageChange: (perPage: number) => void;
}

/**
 * 検索結果テーブル（Figmaデザイン準拠）。
 * PC: 社員ID / 氏名 / 部署 / 役職 / 拠点 / 主なスキル / 資格
 * スマホ: 社員ID / 氏名 / 部署 の3列に省略
 * 仕様書 6.2 によりローディング表示を必須とする。
 */
export function SearchResults({
  results,
  totalCount,
  loading,
  page,
  perPage,
  onPageChange,
  onPerPageChange,
}: SearchResultsProps) {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const totalPages = Math.max(1, Math.ceil(totalCount / perPage));

  // 実APIが page / perPage を無視して全件返す場合に備え、クライアント側でも切り出す
  const rows =
    results.length > perPage ? results.slice((page - 1) * perPage, page * perPage) : results;

  return (
    <section className="rounded-lg border border-input bg-card shadow-card">
      {/* 表示件数は右端に寄せる。スマホ: ページ送りは下部のみ。PC: 表示件数の右にページ送り */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-4 lg:gap-x-[30px] lg:px-5">
        <div className="flex items-center gap-5">
          <h2 className="text-[15px]">検索結果</h2>
          <span className="text-xs text-black/50">{totalCount}件</span>
        </div>
        <label className="ml-auto flex items-center gap-1 text-xs">
          表示件数：
          <select
            value={perPage}
            onChange={(e) => onPerPageChange(Number(e.target.value))}
            className="rounded-[5px] border border-input bg-transparent py-1.5 pr-1 pl-2.5 text-[10px]"
          >
            {PER_PAGE_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}件
              </option>
            ))}
          </select>
        </label>
        <div className="hidden lg:block">
          <Pagination page={page} totalPages={totalPages} onChange={onPageChange} compact />
        </div>
        {isAdmin && (
          <Link
            href="/employees/new"
            className="inline-flex h-[34px] min-w-[100px] items-center justify-center rounded-[5px] border border-input bg-primary px-3 text-sm font-bold whitespace-nowrap text-primary-foreground transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            新規追加
          </Link>
        )}
      </div>

      {loading ? (
        <div className="border-t border-input">
          <LoadingOverlay label="検索中" />
        </div>
      ) : rows.length === 0 ? (
        <p className="border-t border-input px-5 py-10 text-center text-sm text-muted-foreground">
          条件に一致する社員が見つかりませんでした。
        </p>
      ) : (
        <>
          {/* PC: フル列のテーブル */}
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-y border-input bg-skill-bg text-left">
                  <Th className="w-[110px]">社員ID</Th>
                  <Th className="w-[180px]">氏名</Th>
                  <Th className="w-[150px]">部署</Th>
                  <Th className="w-[90px]">役職</Th>
                  <Th className="w-[110px]">拠点</Th>
                  <Th>主なスキル</Th>
                  <Th className="w-[230px]">資格</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id} className="h-[60px] border-b border-input">
                    <Td>{e.employeeId}</Td>
                    <Td>
                      <Link
                        href={`/employees/${e.id}`}
                        className="flex items-center gap-2.5 hover:underline"
                      >
                        <span
                          className="h-[34px] w-[40px] shrink-0 rounded-[5px] bg-[#d9d9d9]"
                          aria-hidden
                        />
                        <span>
                          {e.lastName}　{e.firstName}
                        </span>
                      </Link>
                    </Td>
                    <Td className="text-[10px] whitespace-pre-line">{e.department ?? "-"}</Td>
                    <Td className="text-xs">{e.position ?? "-"}</Td>
                    <Td className="text-xs">{e.location ?? "-"}</Td>
                    <Td>
                      <SkillTags skills={e.skills} />
                    </Td>
                    <Td className="text-[10px] leading-relaxed">
                      {(e.credentials ?? []).length === 0
                        ? "-"
                        : (e.credentials ?? []).map((c) => <div key={c}>{c}</div>)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* スマホ: 3列に省略 */}
          <div className="overflow-x-auto lg:hidden">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-y border-input bg-skill-bg text-left">
                  <Th>社員ID</Th>
                  <Th>氏名</Th>
                  <Th>部署</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id} className="border-b border-input">
                    <Td className="text-xs">{e.employeeId}</Td>
                    <Td>
                      <Link
                        href={`/employees/${e.id}`}
                        className="flex items-center gap-2 hover:underline"
                      >
                        <span
                          className="h-[34px] w-[40px] shrink-0 rounded-[5px] bg-[#d9d9d9]"
                          aria-hidden
                        />
                        <span className="text-xs">
                          {e.lastName}　{e.firstName}
                        </span>
                      </Link>
                    </Td>
                    <Td className="text-[10px] whitespace-pre-line">{e.department ?? "-"}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-center py-4">
            <Pagination page={page} totalPages={totalPages} onChange={onPageChange} />
          </div>
        </>
      )}
    </section>
  );
}

function Th({ children, className }: { children: React.ReactNode; className?: string }) {
  return <th className={cn("px-3 py-2.5 text-sm font-normal", className)}>{children}</th>;
}

function Td({ children, className }: { children: React.ReactNode; className?: string }) {
  return <td className={cn("px-3 py-2 align-middle", className)}>{children}</td>;
}
