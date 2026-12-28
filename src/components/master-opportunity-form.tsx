"use client";

import { useMemo, useState } from "react";
import { STANDARD_TRADES, US_STATES } from "@/lib/vendor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const PRESETS = [15, 30, 60, 120, 240, 1440];

export function MasterOpportunityForm({
  vendors,
  canSeeClientPricing = true,
}: {
  vendors: { id: string; name: string; plan: string; vendorStates: string[]; vendorCities: string[]; vendorTrades: string[] }[];
  canSeeClientPricing?: boolean;
}) {
  const [trades, setTrades] = useState<string[]>([]);
  const [pricingMode, setPricingMode] = useState<"FIXED_PAYOUT" | "REQUEST_QUOTE">("FIXED_PAYOUT");
  const [clientPrice, setClientPrice] = useState("");
  const [vendorPrice, setVendorPrice] = useState("");
  const clientCents = clientPrice ? Math.round(Number(clientPrice) * 100) : null;
  const vendorCents = vendorPrice ? Math.round(Number(vendorPrice) * 100) : null;
  const marginCents = clientCents != null && vendorCents != null ? clientCents - vendorCents : null;
  const [minutes, setMinutes] = useState(60);
  const [targetMode, setTargetMode] = useState<"ALL" | "SELECTED">("ALL");
  const [selected, setSelected] = useState<string[]>([]);
  const [filterState, setFilterState] = useState("");
  const [filterCity, setFilterCity] = useState("");
  const [filterPlan, setFilterPlan] = useState("");
  const [error, setError] = useState<string | null>(null);
  const matching = useMemo(
    () =>
      vendors.filter((vendor) => {
        if (filterState && !vendor.vendorStates.includes(filterState)) return false;
        if (filterCity && !vendor.vendorCities.some((city) => city.toLowerCase() === filterCity.trim().toLowerCase())) return false;
        if (filterPlan && vendor.plan !== filterPlan) return false;
        if (trades.length && !trades.some((trade) => vendor.vendorTrades.includes(trade))) return false;
        return true;
      }),
    [vendors, filterState, filterCity, filterPlan, trades],
  );
  const notifyCount = targetMode === "SELECTED" ? selected.filter((id) => matching.some((vendor) => vendor.id === id)).length : matching.length;

  return (
    <form
      className="space-y-4 rounded-2xl border border-line bg-paper p-5"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const payout = vendorPrice;
        const client = clientPrice;
        void fetch("/api/master/opportunities", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            title: String(data.get("title") ?? ""),
            workOrderNumber: String(data.get("workOrderNumber") ?? ""),
            description: String(data.get("description") ?? ""),
            trades,
            propertyAddress: String(data.get("propertyAddress") ?? ""),
            city: String(data.get("city") ?? ""),
            state: String(data.get("state") ?? ""),
            zip: String(data.get("zip") ?? ""),
            contactName: String(data.get("contactName") ?? ""),
            contactPhone: String(data.get("contactPhone") ?? ""),
            contactEmail: String(data.get("contactEmail") ?? ""),
            pricingMode,
            payoutCents: payout ? Math.round(Number(payout) * 100) : null,
            clientPriceCents: canSeeClientPricing && client ? Math.round(Number(client) * 100) : null,
            dueDate: String(data.get("dueDate") ?? ""),
            acceptWindowMinutes: minutes,
            targetMode,
            companyIds: selected,
            filterState,
            filterCity,
            filterPlan,
          }),
        }).then(async (response) => {
          const body = (await response.json()) as { ok?: boolean; id?: string; error?: string };
          if (!body.ok || !body.id) setError(body.error ?? "The work order could not be sent.");
          else window.location.href = `/master/opportunities/${body.id}`;
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="title">Title</Label>
          <Input id="title" name="title" required />
        </div>
        <div>
          <Label htmlFor="workOrderNumber">Work order #</Label>
          <Input id="workOrderNumber" name="workOrderNumber" placeholder="Auto-generated if blank" />
        </div>
      </div>
      <div>
        <Label htmlFor="propertyAddress">Property address</Label>
        <Input id="propertyAddress" name="propertyAddress" required />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Input name="city" placeholder="City" required />
        <select name="state" className="h-10 rounded-lg border border-line px-3 text-sm" required defaultValue="">
          <option value="">State</option>
          {US_STATES.map((state) => (
            <option key={state} value={state}>
              {state}
            </option>
          ))}
        </select>
        <Input name="zip" placeholder="ZIP" required />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Input name="contactName" placeholder="Onsite contact" />
        <Input name="contactPhone" placeholder="Phone" />
        <Input name="contactEmail" placeholder="Email" />
      </div>
      <div className="flex flex-wrap gap-2">
        {STANDARD_TRADES.map((trade) => (
          <button
            key={trade}
            type="button"
            className={`rounded-full border px-3 py-1 text-xs ${trades.includes(trade) ? "border-copper bg-copper-soft" : "border-line"}`}
            onClick={() => setTrades((current) => (current.includes(trade) ? current.filter((item) => item !== trade) : [...current, trade]))}
          >
            {trade}
          </button>
        ))}
      </div>
      <Textarea name="description" placeholder="Description / scope of work" rows={5} />
      <div className="flex flex-wrap gap-3">
        <label className="text-sm">
          <input type="radio" checked={pricingMode === "FIXED_PAYOUT"} onChange={() => setPricingMode("FIXED_PAYOUT")} /> Fixed vendor contract
        </label>
        <label className="text-sm">
          <input type="radio" checked={pricingMode === "REQUEST_QUOTE"} onChange={() => setPricingMode("REQUEST_QUOTE")} /> Request a quote
        </label>
        <Input name="dueDate" type="date" className="max-w-44" />
      </div>
      <div className={`grid gap-3 ${canSeeClientPricing ? "sm:grid-cols-3" : "sm:grid-cols-1"}`}>
        {canSeeClientPricing ? (
          <div>
            <Label htmlFor="clientPrice">Client / Proposal Price (Master only)</Label>
            <Input id="clientPrice" name="clientPrice" inputMode="decimal" placeholder="0.00" value={clientPrice} onChange={(event) => setClientPrice(event.target.value)} />
          </div>
        ) : null}
        <div>
          <Label htmlFor="payout">Vendor Contract Price</Label>
          <Input id="payout" name="payout" inputMode="decimal" placeholder="0.00" value={vendorPrice} onChange={(event) => setVendorPrice(event.target.value)} />
        </div>
        {canSeeClientPricing ? (
          <div>
            <Label>Net Margin</Label>
            <p className="flex h-10 items-center text-sm font-medium">{marginCents == null ? "—" : `$${(marginCents / 100).toFixed(2)}`}</p>
          </div>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((preset) => (
          <button key={preset} type="button" className={`rounded-full border px-3 py-1 text-xs ${minutes === preset ? "border-copper bg-copper-soft" : "border-line"}`} onClick={() => setMinutes(preset)}>
            {preset < 60 ? `${preset} min` : preset === 60 ? "1 hr" : preset === 1440 ? "24 hr" : `${preset / 60} hr`}
          </button>
        ))}
        <Input type="number" min={1} value={minutes} onChange={(event) => setMinutes(Number(event.target.value) || 1)} className="max-w-28" />
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <select value={filterState} onChange={(event) => setFilterState(event.target.value)} className="h-10 rounded-lg border border-line px-3 text-sm">
          <option value="">Any state</option>
          {US_STATES.map((state) => (
            <option key={state} value={state}>
              {state}
            </option>
          ))}
        </select>
        <Input value={filterCity} onChange={(event) => setFilterCity(event.target.value)} placeholder="Filter city" />
        <select value={filterPlan} onChange={(event) => setFilterPlan(event.target.value)} className="h-10 rounded-lg border border-line px-3 text-sm">
          <option value="">Any plan</option>
          <option value="STARTER">Starter</option>
          <option value="GROWTH">Growth</option>
          <option value="BUSINESS">Business</option>
        </select>
      </div>
      <div className="flex gap-3 text-sm">
        <label>
          <input type="radio" checked={targetMode === "ALL"} onChange={() => setTargetMode("ALL")} /> Send to all matching approved vendors
        </label>
        <label>
          <input type="radio" checked={targetMode === "SELECTED"} onChange={() => setTargetMode("SELECTED")} /> Select specific vendors
        </label>
      </div>
      {targetMode === "SELECTED" ? (
        <div className="space-y-1">
          {matching.map((vendor) => (
            <label key={vendor.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={selected.includes(vendor.id)}
                onChange={(event) => setSelected((current) => (event.target.checked ? [...current, vendor.id] : current.filter((id) => id !== vendor.id)))}
              />
              {vendor.name} · {vendor.plan}
            </label>
          ))}
        </div>
      ) : null}
      <p className="text-sm text-stone-600">Will notify {notifyCount} approved companies</p>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <Button>Send work order</Button>
    </form>
  );
}
