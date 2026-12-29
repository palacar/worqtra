import { MasterPayouts } from "@/components/master-payouts";
import { PageHeader } from "@/components/page-header";
import { formatWhen } from "@/lib/dates";
import { money } from "@/lib/format";
import { getWeeklyPayoutRollup, listVendorPayoutHistory, type PayoutPeriod } from "@/server/vendor-payouts";
import { requireMasterViewer } from "@/server/viewer";

export const metadata = { title: "Weekly Vendor Payouts" };

export default async function MasterPayoutsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; from?: string; to?: string; completedOnly?: string }>;
}) {
  const viewer = await requireMasterViewer("revenue");
  const params = await searchParams;
  const period = (params.period as PayoutPeriod) || "this-week";
  const completedOnly = params.completedOnly !== "false";
  const rollup = await getWeeklyPayoutRollup(viewer, { period, from: params.from, to: params.to, completedOnly });
  const history = await listVendorPayoutHistory(viewer);
  const query = `period=${period}&completedOnly=${completedOnly}${params.from ? `&from=${params.from}` : ""}${params.to ? `&to=${params.to}` : ""}`;
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Worqtra platform"
        title="Weekly Vendor Payouts"
        description="Review completed Worqtra work orders and pay vendors by Mercury ACH, Stripe Global Payouts, or a manual CSV batch."
      />
      <div className="flex flex-wrap gap-2 text-sm">
        {[
          ["this-week", "This Week"],
          ["last-week", "Last Week"],
          ["all", "All Unpaid"],
        ].map(([value, label]) => (
          <a
            key={value}
            href={`/master/payouts?period=${value}&completedOnly=${completedOnly}`}
            className={`rounded-lg border px-3 py-2 ${period === value ? "border-copper bg-copper text-white" : "border-line bg-paper"}`}
          >
            {label}
          </a>
        ))}
        <form className="flex flex-wrap gap-2" action="/master/payouts">
          <input type="hidden" name="period" value="custom" />
          <input type="hidden" name="completedOnly" value={String(completedOnly)} />
          <input type="date" name="from" defaultValue={params.from} className="h-10 rounded-lg border border-line px-3" />
          <input type="date" name="to" defaultValue={params.to} className="h-10 rounded-lg border border-line px-3" />
          <button className="rounded-lg border border-line bg-paper px-3 py-2">Custom Date Range</button>
        </form>
        <a
          href={`/master/payouts?period=${period}&completedOnly=${completedOnly ? "false" : "true"}`}
          className={`rounded-lg border px-3 py-2 ${completedOnly ? "border-copper bg-copper text-white" : "border-line bg-paper"}`}
        >
          {completedOnly ? "Completed work orders only: On" : "Completed work orders only: Off"}
        </a>
      </div>
      <MasterPayouts
        vendors={rollup.vendors.map((vendor) => ({
          ...vendor,
          workOrders: vendor.workOrders.map((order) => ({
            ...order,
            completedAt: order.completedAt ? order.completedAt.toISOString() : null,
          })),
        }))}
        canExecute={Boolean(viewer.isMasterOwner)}
        mercuryNotice={rollup.mercuryNotice}
        stripeNotice={rollup.stripeNotice}
        period={period}
        completedOnly={completedOnly}
      />
      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Payout History</h2>
        <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-stone-500">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Vendor</th>
                <th className="px-4 py-3">Work Orders</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Method / Provider</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Reference</th>
              </tr>
            </thead>
            <tbody>
              {history.map((row) => (
                <tr key={row.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3">{formatWhen(row.date)}</td>
                  <td className="px-4 py-3">{row.companyName}</td>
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
      <p className="sr-only">{query}</p>
    </div>
  );
}
