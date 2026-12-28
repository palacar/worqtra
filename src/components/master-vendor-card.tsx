"use client";

import { useState } from "react";
import { STANDARD_TRADES, US_STATES, vendorStatusLabel } from "@/lib/vendor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function MasterVendorCard({
  vendor,
}: {
  vendor: {
    id: string;
    name: string;
    plan: string;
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
  const [note, setNote] = useState(vendor.vendorReviewNote ?? "");
  const [trades, setTrades] = useState(vendor.vendorTrades.join(", "));
  const [states, setStates] = useState(vendor.vendorStates.join(", "));
  const [cities, setCities] = useState(vendor.vendorCities.join(", "));
  const [error, setError] = useState<string | null>(null);

  async function post(action: "APPROVE" | "REJECT" | "SUSPEND" | "COVERAGE") {
    setError(null);
    const response = await fetch(`/api/master/vendors/${vendor.id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action,
        note,
        trades: trades.split(",").map((item) => item.trim()).filter(Boolean),
        states: states.split(",").map((item) => item.trim()).filter(Boolean),
        cities: cities.split(",").map((item) => item.trim()).filter(Boolean),
      }),
    });
    const body = (await response.json()) as { ok?: boolean; error?: string };
    if (!body.ok) setError(body.error ?? "The vendor could not be updated.");
    else window.location.reload();
  }

  return (
    <article className="rounded-2xl border border-line bg-paper p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl">{vendor.name}</h2>
          <p className="text-sm text-stone-600">
            {vendor.plan} · {vendorStatusLabel(vendor.displayStatus)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          {vendor.w9FileName ? <a className="text-copper" href={`/api/vendor/files/${vendor.id}/w9`}>W-9: {vendor.w9FileName}</a> : <span>No W-9</span>}
          {vendor.coiFileName ? <a className="text-copper" href={`/api/vendor/files/${vendor.id}/coi`}>COI: {vendor.coiFileName}</a> : <span>No COI</span>}
        </div>
      </div>
      <p className="mt-2 text-sm text-stone-600">COI expires {vendor.coiExpiresAt ? vendor.coiExpiresAt.slice(0, 10) : "not set"}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <Input value={trades} onChange={(event) => setTrades(event.target.value)} placeholder={STANDARD_TRADES[0]} />
        <Input value={states} onChange={(event) => setStates(event.target.value)} placeholder={US_STATES[5]} />
        <Input value={cities} onChange={(event) => setCities(event.target.value)} placeholder="Austin" />
      </div>
      <Input className="mt-2" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Review note" />
      {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" onClick={() => void post("APPROVE")}>
          Approve
        </Button>
        <Button type="button" variant="outline" onClick={() => void post("REJECT")}>
          Reject
        </Button>
        <Button type="button" variant="outline" onClick={() => void post("SUSPEND")}>
          Suspend
        </Button>
        <Button type="button" variant="outline" onClick={() => void post("COVERAGE")}>
          Save trades and areas
        </Button>
      </div>
    </article>
  );
}
