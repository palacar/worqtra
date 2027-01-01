import Link from "next/link";
import { listHref, nextSort, type ListQuery } from "@/lib/list-query";

export function SortHeader({
  path,
  query,
  column,
  label,
  defaultDir = "asc",
  align = "left",
}: {
  path: string;
  query: ListQuery;
  column: string;
  label: string;
  defaultDir?: "asc" | "desc";
  align?: "left" | "right";
}) {
  const active = query.sort === column;
  const icon = !active ? "↕" : query.dir === "asc" ? "↑" : "↓";
  return (
    <Link
      href={listHref(path, query, nextSort(query, column, defaultDir))}
      className={`inline-flex items-center gap-1 hover:text-ink ${align === "right" ? "justify-end" : ""}`}
    >
      {label}
      <span aria-hidden="true" className={active ? "text-copper" : "text-stone-400"}>
        {icon}
      </span>
    </Link>
  );
}
