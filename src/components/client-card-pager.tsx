"use client";

import { showingLabel } from "@/lib/client-work";

export function ClientCardPager({
  page,
  pages,
  start,
  end,
  total,
  noun,
  onPage,
}: {
  page: number;
  pages: number;
  start: number;
  end: number;
  total: number;
  noun: string;
  onPage: (page: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2 text-xs text-stone-500">
      <span>{showingLabel(start, end, total, noun)}</span>
      {pages > 1 ? (
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="rounded-md border border-line px-2 py-1 disabled:opacity-40"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
            aria-label="Previous page"
          >
            &lt;
          </button>
          <button
            type="button"
            className="rounded-md border border-line px-2 py-1 disabled:opacity-40"
            disabled={page >= pages}
            onClick={() => onPage(page + 1)}
            aria-label="Next page"
          >
            &gt;
          </button>
        </div>
      ) : null}
    </div>
  );
}
