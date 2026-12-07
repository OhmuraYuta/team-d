import type { ReactNode } from "react";

/**
 * 社員情報詳細（AI_SPECIFICATION.md 5.3）のレイアウト。社員の検索はトップ画面で行う。
 * PC（xl以上）はブラウザの高さに収め（ヘッダー51px + 上下余白48px を除く）、ページ自体はスクロールさせない。
 * 高さが低すぎる画面（720px未満）では潰れないよう min-h で止め、ページスクロールに戻す。
 */
export default function EmployeesLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[1260px] xl:flex xl:h-[calc(100dvh-99px)] xl:min-h-[620px] xl:flex-col">
      {children}
    </div>
  );
}
