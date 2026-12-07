import { cn } from "@/lib/utils";

/** 書き出しSVGのキャレット。next=true で右向きに反転させる。 */
function Caret({ next = false }: { next?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/images/icons/caret-left.svg"
      alt=""
      width={16}
      height={16}
      className={cn("size-4", next && "rotate-180")}
    />
  );
}

/**
 * ページ送り（Figmaデザイン準拠）。
 * compact=true は「< 1 / 10 >」の簡易版、通常は「< 1 2 3 4 5 … 10 >」。
 */
export function Pagination({
  page,
  totalPages,
  onChange,
  compact = false,
}: {
  page: number;
  totalPages: number;
  onChange: (p: number) => void;
  compact?: boolean;
}) {
  const btn =
    "flex size-6 items-center justify-center rounded-[5px] border border-input text-sm disabled:opacity-40";

  if (compact) {
    return (
      <div className="flex items-center gap-[3px]">
        <button
          type="button"
          className={btn}
          onClick={() => onChange(page - 1)}
          disabled={page <= 1}
          aria-label="前のページ"
        >
          <Caret />
        </button>
        <span className="flex size-6 items-center justify-center rounded-[5px] bg-primary text-sm text-primary-foreground">
          {page}
        </span>
        <span className="px-0.5 text-xs text-muted-foreground">/</span>
        <span className="flex size-6 items-center justify-center rounded-[5px] border border-input text-sm">
          {totalPages}
        </span>
        <button
          type="button"
          className={btn}
          onClick={() => onChange(page + 1)}
          disabled={page >= totalPages}
          aria-label="次のページ"
        >
          <Caret next />
        </button>
      </div>
    );
  }

  // ページ番号を省略付きで組み立てる（1 2 3 4 5 … 最終）
  const pages: Array<number | "ellipsis"> = [];
  const maxShown = 5;
  if (totalPages <= maxShown + 1) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    for (let i = 1; i <= maxShown; i++) pages.push(i);
    pages.push("ellipsis");
    pages.push(totalPages);
  }

  return (
    <div className="flex items-center gap-[5px]">
      <button
        type="button"
        className={btn}
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        aria-label="前のページ"
      >
        <Caret />
      </button>
      {pages.map((p, i) =>
        p === "ellipsis" ? (
          <span key={`e-${i}`} className="px-1 text-xs text-muted-foreground">
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => onChange(p)}
            aria-current={p === page ? "page" : undefined}
            className={cn(
              "flex size-6 items-center justify-center rounded-[5px] border text-sm",
              p === page
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-card"
            )}
          >
            {p}
          </button>
        )
      )}
      <button
        type="button"
        className={btn}
        onClick={() => onChange(page + 1)}
        disabled={page >= totalPages}
        aria-label="次のページ"
      >
        <Caret next />
      </button>
    </div>
  );
}
