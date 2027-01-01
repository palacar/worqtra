import Link from "next/link";
import { listHref, pageCount, type ListQuery } from "@/lib/list-query";

export function ListPager({ path, query, total, label }: { path: string; query: ListQuery; total: number; label: string }) {
  const pages = pageCount(total);
  if (pages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-between gap-3 text-sm">
      {query.page > 1 ? (
        <Link className="rounded-lg border border-line bg-paper px-3 py-2" href={listHref(path, query, { page: query.page - 1 })}>
          {label} {query.page - 1}
        </Link>
      ) : (
        <span />
      )}
      <span className="text-stone-500">
        {query.page} / {pages}
      </span>
      {query.page < pages ? (
        <Link className="rounded-lg border border-line bg-paper px-3 py-2" href={listHref(path, query, { page: query.page + 1 })}>
          {label} {query.page + 1}
        </Link>
      ) : (
        <span />
      )}
    </div>
  );
}
