"use client";

import { useRouter } from "next/navigation";
import { listHref, type ListQuery } from "@/lib/list-query";

export function ListToolbar({
  path,
  query,
  statusOptions,
  searchPlaceholder,
  labels,
}: {
  path: string;
  query: ListQuery;
  statusOptions: { value: string; label: string }[];
  searchPlaceholder: string;
  labels: {
    status: string;
    date: string;
    all: string;
    today: string;
    thisWeek: string;
    lastWeek: string;
    thisMonth: string;
    lastMonth: string;
    last30: string;
    thisYear: string;
    custom: string;
    from: string;
    to: string;
    search: string;
  };
}) {
  const router = useRouter();
  const dateOptions = [
    { value: "ALL", label: labels.all },
    { value: "TODAY", label: labels.today },
    { value: "WEEK", label: labels.thisWeek },
    { value: "LAST_WEEK", label: labels.lastWeek },
    { value: "MONTH", label: labels.thisMonth },
    { value: "LAST_MONTH", label: labels.lastMonth },
    { value: "30", label: labels.last30 },
    { value: "YEAR", label: labels.thisYear },
    { value: "CUSTOM", label: labels.custom },
  ];

  function go(patch: Partial<ListQuery>) {
    router.push(listHref(path, query, { ...patch, page: 1 }));
  }

  return (
    <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap gap-2">
        <FilterPill label={labels.status} value={query.status} options={statusOptions} onChange={(status) => go({ status })} />
        <FilterPill label={labels.date} value={query.date} options={dateOptions} onChange={(date) => go({ date: date as ListQuery["date"] })} />
        {query.date === "CUSTOM" ? (
          <>
            <input
              aria-label={labels.from}
              className="h-10 rounded-lg border border-line bg-white px-3 text-sm"
              type="date"
              value={query.from}
              onChange={(event) => go({ date: "CUSTOM", from: event.target.value, to: query.to || event.target.value })}
            />
            <input
              aria-label={labels.to}
              className="h-10 rounded-lg border border-line bg-white px-3 text-sm"
              type="date"
              value={query.to}
              onChange={(event) => go({ date: "CUSTOM", to: event.target.value, from: query.from || event.target.value })}
            />
          </>
        ) : null}
      </div>
      <form
        className="w-full lg:max-w-md"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          go({ q: String(data.get("q") ?? "") });
        }}
      >
        <label className="sr-only" htmlFor={`${path}-search`}>
          {labels.search}
        </label>
        <input
          id={`${path}-search`}
          name="q"
          defaultValue={query.q}
          placeholder={searchPlaceholder}
          className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-white px-3 text-sm text-ink outline-none placeholder:text-stone-400 focus:border-copper"
        />
      </form>
    </div>
  );
}

function FilterPill({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="inline-flex h-10 items-center gap-2 rounded-full border border-[#e2e8f0] bg-white px-3 text-sm text-[#0f172a] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <span className="text-[#64748b]">{label}</span>
      <span className="text-[#cbd5e1]">|</span>
      <select aria-label={`${label} filter`} className="max-w-[11rem] bg-transparent text-sm outline-none" value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
