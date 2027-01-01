"use client";

import { useRouter } from "next/navigation";

export function ScheduleDatePicker({ date, view, tech }: { date: string; view: string; tech?: string }) {
  const router = useRouter();
  return (
    <input
      aria-label="Schedule date"
      className="h-10 rounded-lg border border-line bg-paper px-3 text-sm"
      type="date"
      value={date}
      onChange={(event) => {
        const next = event.target.value;
        if (!next) return;
        const search = new URLSearchParams({ view, date: next });
        if (tech) search.set("tech", tech);
        router.push(`/schedule?${search.toString()}`);
      }}
    />
  );
}
