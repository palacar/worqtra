"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function dollars(cents: number | null) {
  return cents == null ? "" : (cents / 100).toFixed(2);
}

export function MasterOpportunityPricing({
  id,
  clientPriceCents,
  payoutCents,
  canSeeClientPricing = true,
}: {
  id: string;
  clientPriceCents: number | null;
  payoutCents: number | null;
  canSeeClientPricing?: boolean;
}) {
  const [clientPrice, setClientPrice] = useState(dollars(clientPriceCents));
  const [vendorPrice, setVendorPrice] = useState(dollars(payoutCents));
  const [error, setError] = useState<string | null>(null);
  const clientCents = clientPrice ? Math.round(Number(clientPrice) * 100) : null;
  const vendorCents = vendorPrice ? Math.round(Number(vendorPrice) * 100) : null;
  const marginCents = clientCents != null && vendorCents != null ? clientCents - vendorCents : null;

  return (
    <form
      className="space-y-3 rounded-2xl border border-line bg-paper p-5"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        void fetch(`/api/master/opportunities/${id}/pricing`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            ...(canSeeClientPricing ? { clientPriceCents: clientCents } : {}),
            payoutCents: vendorCents,
          }),
        }).then(async (response) => {
          const body = (await response.json()) as { ok?: boolean; error?: string };
          if (!body.ok) setError(body.error ?? "Pricing could not be updated.");
          else window.location.reload();
        });
      }}
    >
      <h2 className="font-serif text-2xl">Work order pricing</h2>
      {canSeeClientPricing ? (
        <div>
          <Label htmlFor="clientPrice">Client / Proposal Price (Master only)</Label>
          <Input id="clientPrice" inputMode="decimal" value={clientPrice} onChange={(event) => setClientPrice(event.target.value)} />
        </div>
      ) : null}
      <div>
        <Label htmlFor="vendorPrice">Vendor Contract Price</Label>
        <Input id="vendorPrice" inputMode="decimal" value={vendorPrice} onChange={(event) => setVendorPrice(event.target.value)} />
      </div>
      {canSeeClientPricing ? (
        <p className="text-sm">
          Net Margin: <span className="font-medium">{marginCents == null ? "—" : `$${(marginCents / 100).toFixed(2)}`}</span>
        </p>
      ) : null}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <Button>Save pricing</Button>
    </form>
  );
}
