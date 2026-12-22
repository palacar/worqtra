"use client";

import { useEffect, useState } from "react";
import { recordMatches } from "@/lib/search-match";

const STATUS_OPTIONS = [
  { value: "ALL", label: "All" },
  { value: "DRAFT", label: "Draft" },
  { value: "AWAITING", label: "Awaiting response" },
  { value: "CHANGES_REQUESTED", label: "Changes requested" },
  { value: "APPROVED", label: "Approved" },
  { value: "DECLINED", label: "Declined" },
];

const DATE_OPTIONS = [
  { value: "ALL", label: "All" },
  { value: "30", label: "Past 30 days" },
  { value: "MONTH", label: "This month" },
  { value: "YEAR", label: "This year" },
];

export function QuotesToolbar({ targetId }: { targetId: string }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("ALL");
  const [date, setDate] = useState("ALL");

  useEffect(() => {
    const root = document.getElementById(targetId);
    if (!root) return;
    const rows = [...root.querySelectorAll<HTMLElement>("[data-search]")];
    const empty = root.querySelector<HTMLElement>("[data-search-empty]");
    const needle = query.trim();
    const todayKey = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Chicago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const month = todayKey.slice(0, 7);
    const year = todayKey.slice(0, 4);
    const cutoffDate = new Date(`${todayKey}T12:00:00Z`);
    cutoffDate.setUTCDate(cutoffDate.getUTCDate() - 30);
    const cutoff = cutoffDate.toISOString().slice(0, 10);
    let shown = 0;
    for (const row of rows) {
      const haystack = row.dataset.search ?? "";
      const cents = row.dataset.amount ? Number(row.dataset.amount) : null;
      const issued = row.dataset.date ?? "";
      const matchesQuery = !needle || recordMatches(haystack, needle, Number.isFinite(cents) ? cents : null);
      const matchesStatus = status === "ALL" || row.dataset.status === status;
      const matchesDate =
        date === "ALL" ||
        (date === "30" && issued >= cutoff) ||
        (date === "MONTH" && issued.startsWith(month)) ||
        (date === "YEAR" && issued.startsWith(year));
      const visible = matchesQuery && matchesStatus && matchesDate;
      row.hidden = !visible;
      if (visible) shown += 1;
    }
    if (empty) empty.hidden = shown > 0 || rows.length === 0;
  }, [query, status, date, targetId]);

  return (
    <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap gap-2">
        <FilterPill label="Status" value={status} options={STATUS_OPTIONS} onChange={setStatus} />
        <FilterPill label="Date" value={date} options={DATE_OPTIONS} onChange={setDate} />
      </div>
      <div className="w-full lg:max-w-md">
        <label className="sr-only" htmlFor={`${targetId}-search`}>
          Search
        </label>
        <input
          id={`${targetId}-search`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search number, client, title, or amount"
          className="h-10 w-full rounded-lg border border-[#e2e8f0] bg-white px-3 text-sm text-ink outline-none placeholder:text-stone-400 focus:border-copper"
        />
      </div>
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
  const current = options.find((option) => option.value === value)?.label ?? "All";
  return (
    <label className="inline-flex h-10 items-center gap-2 rounded-full border border-[#e2e8f0] bg-white px-3 text-sm text-[#0f172a] shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <span className="text-[#64748b]">{label}</span>
      <span className="text-[#cbd5e1]">|</span>
      <select
        aria-label={`${label} filter`}
        className="bg-transparent text-sm outline-none"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <span className="sr-only">{current}</span>
    </label>
  );
}
