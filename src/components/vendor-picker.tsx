"use client";

import { useMemo, useState } from "react";
import { US_STATES, vendorStatusLabel } from "@/lib/vendor";
import { Input } from "@/components/ui/input";

export type VendorPickerOption = {
  id: string;
  name: string;
  plan: string;
  vendorStatus: string;
  displayStatus: string;
  vendorTrades: string[];
  vendorCities: string[];
  vendorStates: string[];
  city: string;
  state: string;
};

function matchesQuery(vendor: VendorPickerOption, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const haystack = [
    vendor.name,
    vendor.city,
    vendor.state,
    vendor.plan,
    vendorStatusLabel(vendor.displayStatus),
    ...vendor.vendorTrades,
    ...vendor.vendorCities,
    ...vendor.vendorStates,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(needle);
}

function servesState(vendor: VendorPickerOption, state: string) {
  if (!state) return true;
  if (vendor.vendorStates.includes(state)) return true;
  return vendor.state.trim().toUpperCase() === state;
}

function locationOf(vendor: VendorPickerOption) {
  const cities = vendor.vendorCities.length ? vendor.vendorCities.join(", ") : vendor.city;
  const states = vendor.vendorStates.length ? vendor.vendorStates.join(", ") : vendor.state;
  return [cities, states].filter(Boolean).join(" · ");
}

export function VendorPicker({
  vendors,
  selected,
  onChange,
  multiple = true,
}: {
  vendors: VendorPickerOption[];
  selected: string[];
  onChange: (ids: string[]) => void;
  multiple?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [open, setOpen] = useState(false);
  const chosen = vendors.filter((vendor) => selected.includes(vendor.id));
  const visible = useMemo(
    () =>
      [...vendors]
        .filter((vendor) => servesState(vendor, stateFilter) && matchesQuery(vendor, query))
        .sort((a, b) => {
          const aApproved = a.displayStatus === "APPROVED" ? 0 : 1;
          const bApproved = b.displayStatus === "APPROVED" ? 0 : 1;
          if (aApproved !== bApproved) return aApproved - bApproved;
          return a.name.localeCompare(b.name);
        }),
    [vendors, query, stateFilter],
  );

  function toggle(id: string) {
    if (!multiple) {
      onChange([id]);
      setOpen(false);
      return;
    }
    onChange(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id]);
  }

  return (
    <div className="space-y-2">
      {chosen.length ? (
        <div className="flex flex-wrap gap-2">
          {chosen.map((vendor) => (
            <button
              key={vendor.id}
              type="button"
              className="rounded-full border border-line bg-sand px-3 py-1 text-xs"
              onClick={() => onChange(selected.filter((id) => id !== vendor.id))}
            >
              {vendor.name} ×
            </button>
          ))}
        </div>
      ) : null}
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_140px]">
        <Input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search company, city, state, or trade"
        />
        <select
          aria-label="State filter"
          value={stateFilter}
          onChange={(event) => {
            setStateFilter(event.target.value);
            setOpen(true);
          }}
          className="h-10 rounded-lg border border-line px-3 text-sm"
        >
          <option value="">All states</option>
          {US_STATES.map((state) => (
            <option key={state} value={state}>
              {state}
            </option>
          ))}
        </select>
      </div>
      {open ? (
        <div className="max-h-64 overflow-y-auto rounded-xl border border-line bg-paper">
          {visible.map((vendor) => {
            const active = selected.includes(vendor.id);
            return (
              <button
                key={vendor.id}
                type="button"
                className={`flex w-full items-start justify-between gap-3 border-b border-line px-3 py-2 text-left text-sm last:border-b-0 ${active ? "bg-copper-soft" : "hover:bg-sand"}`}
                onClick={() => toggle(vendor.id)}
              >
                <span>
                  <span className="block font-medium">{vendor.name}</span>
                  <span className="block text-xs text-stone-500">
                    {[vendor.vendorTrades.join(", ") || "No trades set", locationOf(vendor) || "No location set"].join(" · ")}
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-sand px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide">
                  {vendorStatusLabel(vendor.displayStatus)}
                </span>
              </button>
            );
          })}
          {visible.length === 0 ? <p className="px-3 py-4 text-sm text-stone-500">No companies match that search.</p> : null}
        </div>
      ) : null}
      <p className="text-sm text-stone-600">
        {multiple ? `Selected ${selected.length} vendor${selected.length === 1 ? "" : "s"}` : chosen[0] ? `Selected ${chosen[0].name}` : "Select a vendor"}
      </p>
    </div>
  );
}
