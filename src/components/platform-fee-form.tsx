"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { money } from "@/lib/format";
import { platformFeeCents } from "@/lib/platform-fee";

export function PlatformFeeForm({
  feeBps,
  flatCents,
  canEdit,
}: {
  feeBps: number;
  flatCents: number;
  canEdit: boolean;
}) {
  const [percent, setPercent] = useState((feeBps / 100).toFixed(2));
  const [flat, setFlat] = useState((flatCents / 100).toFixed(2));
  const [error, setError] = useState<string | null>(null);
  const preview = useMemo(() => platformFeeCents(100000, Math.round(Number(percent) * 100), Math.round(Number(flat) * 100)), [percent, flat]);

  return (
    <section className="rounded-2xl border border-line bg-paper p-5">
      <h2 className="font-serif text-2xl">Invoice Payment Platform Fee</h2>
      <p className="mt-1 text-sm text-stone-600">Collected on card and ACH invoice payments. Additional Master Admins can view this rate. Only the Owner can change it.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="feePercent">Percentage fee</Label>
          <Input id="feePercent" value={percent} onChange={(event) => setPercent(event.target.value)} disabled={!canEdit} />
        </div>
        <div>
          <Label htmlFor="feeFlat">Flat fee</Label>
          <Input id="feeFlat" value={flat} onChange={(event) => setFlat(event.target.value)} disabled={!canEdit} />
        </div>
      </div>
      <p className="mt-3 text-sm">On a $1,000 invoice, Worqtra collects {money(preview)}.</p>
      {canEdit ? (
        <Button
          className="mt-3"
          type="button"
          onClick={() => {
            setError(null);
            void fetch("/api/master/revenue/fee", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ percent: Number(percent), flat: Number(flat) }),
            }).then(async (response) => {
              const body = (await response.json()) as { ok?: boolean; error?: string };
              if (!body.ok) setError(body.error ?? "Platform fee could not be saved.");
              else window.location.reload();
            });
          }}
        >
          Save platform fee
        </Button>
      ) : null}
      {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
    </section>
  );
}
