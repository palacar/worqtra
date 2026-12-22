"use client";

import { useEffect, useState } from "react";
import { portalRecordMatches } from "@/lib/portal-search";

export function PortalSearch({ placeholder }: { placeholder: string }) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    const cards = [...document.querySelectorAll<HTMLElement>("[data-portal-card]")];
    const empty = document.querySelector<HTMLElement>("[data-portal-empty]");
    let visible = 0;
    for (const card of cards) {
      const match = portalRecordMatches([card.dataset.search ?? ""], query);
      card.hidden = !match;
      if (match) visible += 1;
    }
    if (empty) empty.hidden = visible > 0 || cards.length === 0;
  }, [query]);

  return (
    <div className="mb-5">
      <label className="sr-only" htmlFor="portal-search">
        Search
      </label>
      <input
        id="portal-search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={placeholder}
        className="h-11 w-full rounded-lg border border-[#e2e8f0] bg-white px-3 text-sm text-[#0f172a] shadow-[0_1px_2px_rgba(15,23,42,0.04)] outline-none placeholder:text-stone-400 focus:border-copper"
      />
    </div>
  );
}
