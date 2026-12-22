"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Search } from "lucide-react";

type Hit = { id: string; href: string; title: string; subtitle: string };
type Group = { key: string; label: string; items: Hit[] };

export function GlobalSearch({
  autoFocus = false,
  onNavigate,
  placeholder = "Search clients, jobs, invoices",
}: {
  autoFocus?: boolean;
  onNavigate?: () => void;
  placeholder?: string;
}) {
  const router = useRouter();
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState<Group[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const hits = groups.flatMap((group) => group.items);

  useEffect(() => {
    const needle = query.trim();
    if (needle.length < 2) {
      setGroups([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(needle)}`, { signal: controller.signal });
        if (!response.ok) {
          setGroups([]);
          return;
        }
        const data = (await response.json()) as { groups?: Group[] };
        setGroups(data.groups ?? []);
        setActive(0);
        setOpen(true);
      } catch (error) {
        if ((error as { name?: string }).name !== "AbortError") setGroups([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 160);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    function onPointer(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, []);

  function go(hit: Hit) {
    setOpen(false);
    setQuery("");
    onNavigate?.();
    router.push(hit.href);
  }

  return (
    <div ref={rootRef} className="relative w-full">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
      <input
        value={query}
        autoFocus={autoFocus}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        placeholder={placeholder}
        className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-sm text-ink outline-none placeholder:text-stone-400 focus:border-copper"
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          if (query.trim().length >= 2) setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpen(false);
            (event.target as HTMLInputElement).blur();
            onNavigate?.();
          }
          if (!open || hits.length === 0) return;
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((index) => (index + 1) % hits.length);
          }
          if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((index) => (index - 1 + hits.length) % hits.length);
          }
          if (event.key === "Enter") {
            event.preventDefault();
            const hit = hits[active];
            if (hit) go(hit);
          }
        }}
      />
      {open && query.trim().length >= 2 ? (
        <div id={listId} role="listbox" className="absolute right-0 z-50 mt-2 max-h-[70vh] w-full min-w-[16rem] overflow-y-auto rounded-xl border border-[#e2e8f0] bg-white shadow-[0_10px_25px_-5px_rgba(15,23,42,0.12),0_4px_10px_-4px_rgba(15,23,42,0.06)] max-lg:fixed max-lg:left-3 max-lg:right-3 max-lg:top-16 max-lg:w-auto">
          {loading && hits.length === 0 ? <p className="px-3 py-3 text-sm text-stone-500">Searching…</p> : null}
          {!loading && hits.length === 0 ? <p className="px-3 py-3 text-sm text-stone-500">No matches</p> : null}
          {groups.map((group) => (
            <div key={group.key} className="border-b border-line last:border-b-0">
              <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-stone-500">{group.label}</p>
              {group.items.map((hit) => {
                const index = hits.findIndex((item) => item.id === hit.id && item.href === hit.href);
                return (
                  <button
                    key={`${hit.href}-${hit.id}`}
                    type="button"
                    role="option"
                    aria-selected={index === active}
                    className={`block w-full px-3 py-2 text-left ${index === active ? "bg-copper-soft" : "hover:bg-[#f8fafc]"}`}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => go(hit)}
                  >
                    <span className="block text-sm font-medium text-ink">{hit.title}</span>
                    <span className="block truncate text-xs text-stone-500">{hit.subtitle}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
