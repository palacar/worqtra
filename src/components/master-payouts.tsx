"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatWhen } from "@/lib/dates";
import { money } from "@/lib/format";

type VendorRollup = {
  companyId: string;
  companyName: string;
  workOrderCount: number;
  amountCents: number;
  readiness: string;
  workOrders: { id: string; workOrderNumber: string; title: string; payoutCents: number; completedAt: string | Date | null }[];
};

export function MasterPayouts({
  vendors,
  canExecute,
  mercuryNotice,
  stripeNotice,
  period,
  completedOnly,
}: {
  vendors: VendorRollup[];
  canExecute: boolean;
  mercuryNotice: string | null;
  stripeNotice: string | null;
  period: string;
  completedOnly: boolean;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [provider, setProvider] = useState<"mercury" | "stripe" | "manual">("manual");
  const [method, setMethod] = useState<"MANUAL_ACH" | "CHECK" | "OTHER">("MANUAL_ACH");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const chosen = useMemo(() => vendors.filter((vendor) => selected.includes(vendor.companyId)), [vendors, selected]);

  async function run(companyId: string, workOrderIds: string[]) {
    setError(null);
    const response = await fetch("/api/master/payouts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: provider,
        companyId,
        workOrderIds,
        provider: method,
        reference,
        note,
      }),
    });
    const body = (await response.json()) as { ok?: boolean; error?: string };
    if (!body.ok) throw new Error(body.error ?? "The payout could not be recorded.");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <a className="rounded-lg border border-line bg-paper px-3 py-2 text-sm" href={`/api/master/payouts/export?period=${period}&completedOnly=${completedOnly}`}>
          Export Weekly Payout CSV
        </a>
      </div>
      {vendors.map((vendor) => (
        <article key={vendor.companyId} className="rounded-2xl border border-line bg-paper p-5">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              className="mt-1"
              checked={selected.includes(vendor.companyId)}
              onChange={(event) =>
                setSelected((current) => (event.target.checked ? [...current, vendor.companyId] : current.filter((id) => id !== vendor.companyId)))
              }
            />
            <span className="flex-1">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-serif text-2xl">{vendor.companyName}</span>
                <span className="text-sm">{vendor.readiness}</span>
              </span>
              <span className="mt-1 block text-sm text-stone-600">
                {vendor.workOrderCount} work order{vendor.workOrderCount === 1 ? "" : "s"} · {money(vendor.amountCents)} owed
              </span>
              <details className="mt-2 text-sm">
                <summary>Work orders</summary>
                <ul className="mt-2 space-y-1">
                  {vendor.workOrders.map((order) => (
                    <li key={order.id}>
                      {order.workOrderNumber} · {order.title} · {money(order.payoutCents)}
                      {order.completedAt ? ` · ${formatWhen(new Date(order.completedAt))}` : ""}
                    </li>
                  ))}
                </ul>
              </details>
            </span>
          </label>
        </article>
      ))}
      {vendors.length === 0 ? <p className="text-sm text-stone-500">No unpaid work orders in this period.</p> : null}
      <div className="space-y-3 rounded-2xl border border-line bg-paper p-5">
        <h2 className="font-serif text-2xl">Pay selected vendors</h2>
        <div className="flex flex-wrap gap-3 text-sm">
          <label>
            <input type="radio" checked={provider === "mercury"} onChange={() => setProvider("mercury")} /> Mercury ACH ($0)
          </label>
          <label>
            <input type="radio" checked={provider === "stripe"} onChange={() => setProvider("stripe")} /> Stripe Global Payouts ($1.50)
          </label>
          <label>
            <input type="radio" checked={provider === "manual"} onChange={() => setProvider("manual")} /> Manual / CSV
          </label>
        </div>
        {provider === "mercury" && mercuryNotice ? <p className="text-sm text-stone-600">{mercuryNotice}</p> : null}
        {provider === "stripe" && stripeNotice ? <p className="text-sm text-stone-600">{stripeNotice}</p> : null}
        {provider === "manual" ? (
          <div className="grid gap-2 sm:grid-cols-3">
            <select value={method} onChange={(event) => setMethod(event.target.value as typeof method)} className="h-10 rounded-lg border border-line px-3 text-sm">
              <option value="MANUAL_ACH">Manual ACH</option>
              <option value="CHECK">Check</option>
              <option value="OTHER">Other</option>
            </select>
            <Input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Reference / check #" />
            <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Note" />
          </div>
        ) : null}
        {canExecute ? (
          <Button
            type="button"
            disabled={chosen.length === 0}
            onClick={() => {
              void (async () => {
                try {
                  for (const vendor of chosen) await run(vendor.companyId, vendor.workOrders.map((order) => order.id));
                  window.location.reload();
                } catch (caught) {
                  setError(caught instanceof Error ? caught.message : "The payout could not be recorded.");
                }
              })();
            }}
          >
            {provider === "manual" ? "Mark Paid / Record Payout" : "Send payout"}
          </Button>
        ) : (
          <p className="text-sm text-stone-600">Only the Owner Master Admin can send or record payouts.</p>
        )}
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
      </div>
    </div>
  );
}
