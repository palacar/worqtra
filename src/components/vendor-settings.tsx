"use client";

import { useMemo, useState } from "react";
import { STANDARD_TRADES, US_STATES, vendorStatusLabel } from "@/lib/vendor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function VendorSettings({
  companyId,
  profile,
}: {
  companyId: string;
  profile: {
    workNetworkOptIn: boolean;
    displayStatus: string;
    vendorReviewNote: string | null;
    vendorTrades: string[];
    vendorStates: string[];
    vendorCities: string[];
    w9FileName: string | null;
    coiFileName: string | null;
    coiExpiresAt: string | null;
  };
}) {
  const [optIn, setOptIn] = useState(profile.workNetworkOptIn);
  const [trades, setTrades] = useState(profile.vendorTrades);
  const [states, setStates] = useState(profile.vendorStates);
  const [cities, setCities] = useState(profile.vendorCities.join(", "));
  const [customTrade, setCustomTrade] = useState("");
  const [expires, setExpires] = useState(profile.coiExpiresAt?.slice(0, 10) ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const cityList = useMemo(() => cities.split(",").map((item) => item.trim()).filter(Boolean), [cities]);

  async function save() {
    setPending(true);
    setError(null);
    const form = new FormData();
    form.set("workNetworkOptIn", optIn ? "true" : "false");
    form.set("trades", trades.join("|"));
    form.set("states", states.join("|"));
    form.set("cities", cityList.join("|"));
    form.set("coiExpiresAt", expires);
    const response = await fetch("/api/vendor/compliance", { method: "POST", body: form });
    const body = (await response.json()) as { ok?: boolean; error?: string };
    setPending(false);
    if (!body.ok) setError(body.error ?? "The vendor profile could not be saved.");
    else window.location.reload();
  }

  async function upload(kind: "w9" | "coi", file: File | undefined) {
    if (!file) return;
    setPending(true);
    setError(null);
    const form = new FormData();
    form.set("kind", kind);
    form.set("file", file);
    form.set("coiExpiresAt", expires);
    const response = await fetch("/api/vendor/compliance", { method: "POST", body: form });
    const body = (await response.json()) as { ok?: boolean; error?: string };
    setPending(false);
    if (!body.ok) setError(body.error ?? "The document could not be uploaded.");
    else window.location.reload();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl">Work Opportunities Network</h2>
          <p className="mt-1 text-sm text-stone-600">Opt in to receive Worqtra work orders after W-9 and insurance review.</p>
        </div>
        <span className="rounded-full bg-sand px-3 py-1 text-xs font-medium">{vendorStatusLabel(profile.displayStatus)}</span>
      </div>
      {profile.vendorReviewNote ? <p className="text-sm text-stone-600">Master note: {profile.vendorReviewNote}</p> : null}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={optIn} onChange={(event) => setOptIn(event.target.checked)} />
        Receive Work Opportunities from Worqtra
      </label>
      <div>
        <p className="mb-2 text-sm font-medium">Trades</p>
        <div className="flex flex-wrap gap-2">
          {[...new Set([...STANDARD_TRADES, ...trades])].map((trade) => {
            const selected = trades.includes(trade);
            return (
              <button
                key={trade}
                type="button"
                className={`rounded-full border px-3 py-1 text-xs ${selected ? "border-copper bg-copper-soft" : "border-line"}`}
                onClick={() => setTrades((current) => (selected ? current.filter((item) => item !== trade) : [...current, trade]))}
              >
                {trade}
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex gap-2">
          <Input value={customTrade} onChange={(event) => setCustomTrade(event.target.value)} placeholder="Add a custom trade" />
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (!customTrade.trim()) return;
              setTrades((current) => [...current, customTrade.trim()]);
              setCustomTrade("");
            }}
          >
            Add
          </Button>
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Service states</p>
        <div className="flex flex-wrap gap-2">
          {US_STATES.map((state) => {
            const selected = states.includes(state);
            return (
              <button
                key={state}
                type="button"
                className={`rounded-full border px-2 py-1 text-xs ${selected ? "border-copper bg-copper-soft" : "border-line"}`}
                onClick={() => setStates((current) => (selected ? current.filter((item) => item !== state) : [...current, state]))}
              >
                {state}
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <Label htmlFor="vendor-cities">Service cities</Label>
        <Input id="vendor-cities" value={cities} onChange={(event) => setCities(event.target.value)} placeholder="Austin, Denver, Seattle" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="w9">W-9</Label>
          <Input id="w9" type="file" accept=".pdf,image/png,image/jpeg,image/webp" onChange={(event) => void upload("w9", event.target.files?.[0])} />
          {profile.w9FileName ? (
            <a className="mt-1 inline-block text-sm text-copper" href={`/api/vendor/files/${companyId}/w9`}>
              {profile.w9FileName}
            </a>
          ) : null}
        </div>
        <div>
          <Label htmlFor="coi">Certificate of Insurance</Label>
          <Input id="coi" type="file" accept=".pdf,image/png,image/jpeg,image/webp" onChange={(event) => void upload("coi", event.target.files?.[0])} />
          <Label htmlFor="coi-expires" className="mt-2">
            Insurance expiration
          </Label>
          <Input id="coi-expires" type="date" value={expires} onChange={(event) => setExpires(event.target.value)} />
          {profile.coiFileName ? (
            <a className="mt-1 inline-block text-sm text-copper" href={`/api/vendor/files/${companyId}/coi`}>
              {profile.coiFileName}
            </a>
          ) : null}
        </div>
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <Button type="button" disabled={pending} onClick={() => void save()}>
        {pending ? "Saving…" : "Save work network profile"}
      </Button>
    </div>
  );
}
