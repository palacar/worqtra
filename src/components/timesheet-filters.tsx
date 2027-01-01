"use client";

import { useMemo, useState } from "react";

export function TimesheetFilters({
  people,
  personId,
  preset,
  from,
  to,
  lastWeek,
  thisWeek,
}: {
  people: { id: string; name: string }[];
  personId: string;
  preset: "last-week" | "this-week" | "custom";
  from: string;
  to: string;
  lastWeek: { from: string; to: string };
  thisWeek: { from: string; to: string };
}) {
  const [query, setQuery] = useState("");
  const matches = useMemo(
    () => people.filter((person) => person.name.toLowerCase().includes(query.trim().toLowerCase())),
    [people, query],
  );

  function go(next: { person?: string; preset?: string; from?: string; to?: string }) {
    const params = new URLSearchParams();
    const chosenPreset = next.preset ?? preset;
    params.set("preset", chosenPreset);
    params.set("person", next.person ?? personId);
    if (chosenPreset === "custom") {
      params.set("from", next.from ?? from);
      params.set("to", next.to ?? to);
    }
    window.location.href = `/timesheets?${params.toString()}`;
  }

  return (
    <div className="mb-4 space-y-3 rounded-2xl border border-line bg-paper p-4">
      <div className="flex flex-wrap gap-2 text-sm">
        <button type="button" className={`rounded-lg border px-3 py-2 ${preset === "last-week" ? "border-copper bg-copper text-white" : "border-line"}`} onClick={() => go({ preset: "last-week", from: lastWeek.from, to: lastWeek.to })}>
          Last week (Sun–Sat)
        </button>
        <button type="button" className={`rounded-lg border px-3 py-2 ${preset === "this-week" ? "border-copper bg-copper text-white" : "border-line"}`} onClick={() => go({ preset: "this-week", from: thisWeek.from, to: thisWeek.to })}>
          This week (Sun–Sat)
        </button>
        <button type="button" className={`rounded-lg border px-3 py-2 ${preset === "custom" ? "border-copper bg-copper text-white" : "border-line"}`} onClick={() => go({ preset: "custom" })}>
          Custom
        </button>
      </div>
      {preset === "custom" ? (
        <form className="flex flex-wrap items-end gap-2 text-sm" action="/timesheets">
          <input type="hidden" name="preset" value="custom" />
          <input type="hidden" name="person" value={personId} />
          <label className="grid gap-1">
            From
            <input type="date" name="from" defaultValue={from} className="h-10 rounded-lg border border-line px-3" />
          </label>
          <label className="grid gap-1">
            To
            <input type="date" name="to" defaultValue={to} className="h-10 rounded-lg border border-line px-3" />
          </label>
          <button className="h-10 rounded-lg border border-line px-3">Show range</button>
        </form>
      ) : null}
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          Find a person
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search team" className="h-10 rounded-lg border border-line px-3" />
        </label>
        <label className="grid gap-1 text-sm">
          Person
          <select value={personId} onChange={(event) => go({ person: event.target.value })} className="h-10 rounded-lg border border-line bg-white px-3">
            <option value="all">All</option>
            {matches.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
