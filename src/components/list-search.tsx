"use client";

import { useEffect, useState } from "react";
import { recordMatches } from "@/lib/search-match";

export function ListSearch({
  targetId,
  placeholder,
}: {
  targetId: string;
  placeholder: string;
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    const root = document.getElementById(targetId);
    if (!root) return;
    const rows = [...root.querySelectorAll<HTMLElement>("[data-search]")];
    const empty = root.querySelector<HTMLElement>("[data-search-empty]");
    const needle = query.trim();
    let shown = 0;
    for (const row of rows) {
      const haystack = row.dataset.search ?? "";
      const cents = row.dataset.amount ? Number(row.dataset.amount) : null;
      const visible = !needle || recordMatches(haystack, needle, Number.isFinite(cents) ? cents : null);
      row.hidden = !visible;
      if (visible) shown += 1;
    }
    if (empty) empty.hidden = !needle || shown > 0 || rows.length === 0;
  }, [query, targetId]);

  return (
    <div className="mb-4">
      <label className="sr-only" htmlFor={`${targetId}-search`}>
        Search
      </label>
      <input
        id={`${targetId}-search`}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none placeholder:text-stone-400 focus:border-copper sm:max-w-md"
      />
    </div>
  );
}
