import { addDateKey, mondayKey, monthRange, todayKey } from "@/lib/dates";
import { oneParam } from "@/lib/format";

export const LIST_PAGE_SIZE = 25;

export const DATE_FILTERS = ["ALL", "TODAY", "WEEK", "LAST_WEEK", "MONTH", "LAST_MONTH", "30", "YEAR", "CUSTOM"] as const;
export type DateFilter = (typeof DATE_FILTERS)[number];

export type ListQuery = {
  q: string;
  status: string;
  date: DateFilter;
  from: string;
  to: string;
  sort: string;
  dir: "asc" | "desc";
  page: number;
};

export function parseListQuery(
  params: Record<string, string | string[] | undefined>,
  defaults: { sort: string; dir?: "asc" | "desc" },
): ListQuery {
  const dateRaw = oneParam(params.date) || "ALL";
  const date = (DATE_FILTERS as readonly string[]).includes(dateRaw) ? (dateRaw as DateFilter) : "ALL";
  const dirRaw = oneParam(params.dir);
  const page = Math.max(1, Number(oneParam(params.page) || "1") || 1);
  return {
    q: (oneParam(params.q) || "").trim().slice(0, 80),
    status: oneParam(params.status) || "ALL",
    date,
    from: oneParam(params.from) || "",
    to: oneParam(params.to) || "",
    sort: oneParam(params.sort) || defaults.sort,
    dir: dirRaw === "asc" || dirRaw === "desc" ? dirRaw : defaults.dir ?? "desc",
    page,
  };
}

export function dateRangeFor(query: Pick<ListQuery, "date" | "from" | "to">, today = todayKey()) {
  if (query.date === "ALL") return null;
  if (query.date === "TODAY") return { from: today, to: today };
  if (query.date === "WEEK") {
    const from = mondayKey(today);
    return { from, to: addDateKey(from, 6) };
  }
  if (query.date === "LAST_WEEK") {
    const from = addDateKey(mondayKey(today), -7);
    return { from, to: addDateKey(from, 6) };
  }
  if (query.date === "MONTH") return monthRange(today);
  if (query.date === "LAST_MONTH") {
    const [year, month] = today.split("-").map(Number);
    const prev = month === 1 ? `${year - 1}-12-01` : `${year}-${String(month - 1).padStart(2, "0")}-01`;
    return monthRange(prev);
  }
  if (query.date === "30") return { from: addDateKey(today, -29), to: today };
  if (query.date === "YEAR") return { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` };
  if (query.date === "CUSTOM" && query.from && query.to) {
    return query.from <= query.to ? { from: query.from, to: query.to } : { from: query.to, to: query.from };
  }
  return null;
}

export function listHref(path: string, query: ListQuery, patch: Partial<ListQuery> = {}) {
  const next = { ...query, ...patch };
  const search = new URLSearchParams();
  if (next.q) search.set("q", next.q);
  if (next.status && next.status !== "ALL") search.set("status", next.status);
  if (next.date && next.date !== "ALL") search.set("date", next.date);
  if (next.date === "CUSTOM" && next.from) search.set("from", next.from);
  if (next.date === "CUSTOM" && next.to) search.set("to", next.to);
  if (next.sort) search.set("sort", next.sort);
  if (next.dir) search.set("dir", next.dir);
  if (next.page > 1) search.set("page", String(next.page));
  const encoded = search.toString();
  return encoded ? `${path}?${encoded}` : path;
}

export function nextSort(query: ListQuery, column: string, defaultDir: "asc" | "desc" = "asc") {
  if (query.sort !== column) return { sort: column, dir: defaultDir, page: 1 };
  return { sort: column, dir: query.dir === "asc" ? "desc" : "asc", page: 1 } as const;
}

export function formatRequested(date: Date, locale = "en-US", today = todayKey()) {
  const key = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  const weekStart = mondayKey(today);
  const weekEnd = addDateKey(weekStart, 6);
  if (key >= weekStart && key <= weekEnd) {
    return new Intl.DateTimeFormat(locale, { timeZone: "America/Chicago", weekday: "short" }).format(date);
  }
  return new Intl.DateTimeFormat(locale, {
    timeZone: "America/Chicago",
    month: "short",
    day: "numeric",
    ...(key.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
  }).format(date);
}

export function pageCount(total: number, size = LIST_PAGE_SIZE) {
  return Math.max(1, Math.ceil(total / size));
}
