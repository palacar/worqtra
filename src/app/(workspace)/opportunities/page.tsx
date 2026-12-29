import Link from "next/link";
import { OpportunityActions } from "@/components/opportunity-actions";
import { OpportunityCountdown } from "@/components/opportunity-countdown";
import { PageHeader } from "@/components/page-header";
import { formatWhen } from "@/lib/dates";
import { money } from "@/lib/format";
import { listCompanyOpportunities } from "@/server/opportunities";
import { listVendorPayoutHistory } from "@/server/vendor-payouts";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Opportunities" };

export default async function OpportunitiesPage() {
  const viewer = await requireViewer();
  const { open, accepted, earnings } = await listCompanyOpportunities(viewer);
  const payouts = await listVendorPayoutHistory(viewer);
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Work" title="Opportunities" description="Open Worqtra work orders sent to this company. The first approved company to accept gets the job." />
      <div className="grid gap-3 sm:grid-cols-3">
        {(
          [
            ["Today", earnings.today],
            ["This week", earnings.week],
            ["This month", earnings.month],
          ] as const
        ).map(([label, bucket]) => (
          <div key={label} className="rounded-2xl border border-line bg-paper p-4">
            <p className="text-xs uppercase tracking-wide text-stone-500">{label} vendor earnings</p>
            <p className="font-serif text-3xl">{money(bucket.totalCents)}</p>
            <p className="mt-1 text-xs text-stone-500">
              Active {money(bucket.activeCents)} · Completed {money(bucket.completedCents)}
            </p>
          </div>
        ))}
      </div>
      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Open opportunities</h2>
        {open.length === 0 ? <p className="text-sm text-stone-500">No open work orders right now.</p> : null}
        {open.map((item) => (
          <article key={item.id} className="rounded-2xl border border-line bg-paper p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-copper">{item.workOrderNumber}</p>
                <h3 className="font-serif text-2xl">{item.title}</h3>
                <p className="mt-1 text-sm text-stone-600">
                  {item.city}, {item.state} · {item.trades.join(", ") || "Any trade"}
                </p>
              </div>
              <OpportunityCountdown expiresAt={item.expiresAt.toISOString()} />
            </div>
            <p className="mt-3 whitespace-pre-wrap text-sm">{item.description}</p>
            <p className="mt-2 text-sm font-medium">
              Vendor Contract Price: {item.pricingMode === "FIXED_PAYOUT" ? money(item.payoutCents ?? 0) : item.payoutCents != null ? money(item.payoutCents) : "Quote requested"}
            </p>
            <div className="mt-4">
              <OpportunityActions id={item.id} />
            </div>
          </article>
        ))}
      </section>
      <section className="space-y-3">
        <h2 className="font-serif text-2xl">My accepted work orders</h2>
        {accepted.length === 0 ? <p className="text-sm text-stone-500">No accepted work orders yet.</p> : null}
        {accepted.map((item) => (
          <Link key={item.id} href={`/opportunities/${item.id}`} className="block rounded-2xl border border-line bg-paper p-5">
            <p className="text-xs uppercase tracking-wide text-copper">{item.workOrderNumber}</p>
            <h3 className="font-serif text-2xl">{item.title}</h3>
            <p className="mt-1 text-sm text-stone-600">
              {item.liveStatus.label}
              {item.liveStatus.detail ? ` · ${item.liveStatus.detail}` : ""}
            </p>
            <p className="mt-2 text-xs uppercase tracking-wide text-copper">{item.vendorPayoutId ? "Paid" : "Pending Payout"}</p>
          </Link>
        ))}
      </section>
      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Payout History</h2>
        {payouts.length === 0 ? <p className="text-sm text-stone-500">No payouts recorded yet.</p> : null}
        <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-stone-500">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Work Orders</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Reference</th>
              </tr>
            </thead>
            <tbody>
              {payouts.map((row) => (
                <tr key={row.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3">{formatWhen(row.date)}</td>
                  <td className="px-4 py-3">{row.workOrders.join(", ")}</td>
                  <td className="px-4 py-3">{money(row.amountCents)}</td>
                  <td className="px-4 py-3">{row.provider}</td>
                  <td className="px-4 py-3">{row.status}</td>
                  <td className="px-4 py-3">{row.reference || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
