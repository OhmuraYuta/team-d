"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { searchEmployees } from "@/lib/api";
import type { EmployeeSearchParams, EmployeeSummary } from "@/lib/types";
import { ThankYouMessages } from "./_components/ThankYouMessages";
import {
  DEFAULT_PER_PAGE,
  SearchConditions,
  consumeHomeStatusMessage,
  readHomeSearch,
  rememberHomeQuery,
  toSearchForm,
  writeHomeSearch,
  type HomeSearchState,
} from "@/components/employee-search";
import { SearchResults } from "./_components/SearchResults";

/**
 * トップ画面（AI_SPECIFICATION.md 5.2 / Figma「04-01 トップ」準拠）。
 * ありがとうメッセージ + 社員検索フォーム + 検索結果。
 */
export default function TopPage() {
  // useSearchParams を使うため Suspense で包む（Next.js の要件）
  return (
    <Suspense>
      <TopPageContent />
    </Suspense>
  );
}

function TopPageContent() {
  const router = useRouter();
  const pathname = usePathname();
  // 検索条件・ページ・表示件数はURLのクエリに持たせ、社員詳細から戻っても復元できるようにする
  const queryString = useSearchParams().toString();
  const search = useMemo(() => readHomeSearch(new URLSearchParams(queryString)), [queryString]);
  // 入力欄に戻す値。ページ送り等では変えず、条件が変わったときだけ作り直す
  const paramsQuery = writeHomeSearch({
    params: search.params,
    page: 1,
    perPage: DEFAULT_PER_PAGE,
  });
  const formValues = useMemo(
    () => toSearchForm(readHomeSearch(new URLSearchParams(paramsQuery)).params),
    [paramsQuery]
  );

  const [results, setResults] = useState<EmployeeSummary[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    const message = consumeHomeStatusMessage();
    if (message) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStatusMessage(message);
    }
  }, []);

  const runSearch = useCallback(async ({ params, page, perPage }: HomeSearchState) => {
    setLoading(true);
    try {
      const res = await searchEmployees({ ...params, page, perPage });
      setResults(res.results);
      setTotalCount(res.totalCount);
    } catch {
      setResults([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, []);

  // 初回表示 + URL（条件・ページ・表示件数）の変更時に検索する。
  // 外部（API）との同期なので effect が適切。runSearch 内の setLoading が
  // 同期的な setState と判定されるが、意図した取得処理のためルールを無効化する。
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void runSearch(search);
    rememberHomeQuery(queryString);
  }, [search, queryString, runSearch]);

  /** URLを書き換えて検索し直す（履歴は増やさない） */
  const navigate = (next: HomeSearchState) => {
    const query = writeHomeSearch(next);
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const handleSearch = (params: EmployeeSearchParams) =>
    // 条件を変えたら1ページ目に戻す
    navigate({ ...search, params, page: 1 });

  return (
    // 最大幅はページごとに決める（シェル側では制限しない）。
    // 高さは画面に合わせ（ヘッダー51px + 上下余白 スマホ40px / PC48px を除く）、検索結果だけを中でスクロールさせる。
    // 検索結果は最低300px確保し、足りない画面（検索条件を開いたスマホ等）はページ全体のスクロールに戻る。
    <div className="mx-auto flex min-h-[calc(100dvh-91px)] w-full max-w-[1260px] flex-col gap-2.5 lg:min-h-[calc(100dvh-99px)]">
      {statusMessage && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-sm text-success"
        >
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            aria-label="閉じる"
            className="min-h-6 min-w-6 shrink-0 rounded px-1.5 py-0.5 text-xs hover:bg-success/15"
          >
            ✕
          </button>
        </div>
      )}
      <ThankYouMessages />
      <SearchConditions onSearch={handleSearch} values={formValues} />
      <SearchResults
        results={results}
        totalCount={totalCount}
        loading={loading}
        page={search.page}
        perPage={search.perPage}
        onPageChange={(page) => navigate({ ...search, page })}
        onPerPageChange={(perPage) => navigate({ ...search, perPage, page: 1 })}
        // basis-0: 中身の行数で伸びず、残りの高さだけを使う（flex-1 の 0% だと高さ未確定時に中身の高さになる）
        className="min-h-[300px] grow basis-0"
      />
    </div>
  );
}
