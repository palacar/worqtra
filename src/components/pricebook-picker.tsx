"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { money } from "@/lib/format";

export type PricebookPick = {
  id: string;
  name: string;
  description: string;
  unitPriceCents: number;
  taxable: boolean;
};

export function PricebookPicker({
  items,
  onPick,
}: {
  items: PricebookPick[];
  onPick: (item: PricebookPick) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const matches = useMemo(
    () => items.filter((item) => `${item.name} ${item.description}`.toLowerCase().includes(query.toLowerCase())).slice(0, 12),
    [items, query],
  );
  if (!items.length) return null;
  return (
    <div>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen((value) => !value)}>
        Add from pricing guide
      </Button>
      {open ? (
        <div className="mt-2 space-y-2 rounded-xl border border-line bg-white p-3">
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search pricing guide" />
          <ul className="max-h-48 space-y-1 overflow-y-auto">
            {matches.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-left text-sm hover:bg-stone-50"
                  onClick={() => {
                    onPick(item);
                    setOpen(false);
                    setQuery("");
                  }}
                >
                  <span>{item.name}</span>
                  <span>{money(item.unitPriceCents)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
