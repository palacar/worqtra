import { MetricsChart } from "@/components/metrics-chart";
import { PageHeader } from "@/components/page-header";
import { formatPercent, money } from "@/lib/format";
import { defaultMetricsRange, getMasterMetrics } from "@/server/metrics";
import { requireMasterViewer } from "@/server/viewer";

export const metadata = { title: "Metrics" };

export default async function MasterMetricsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const viewer = await requireMasterViewer("metrics");
  const params = await searchParams;
  const range = defaultMetricsRange(params.from, params.to);
  const report = await getMasterMetrics(viewer, range);
  const exportHref = `/api/master/metrics/export?from=${range.from}&to=${range.to}`;
  const cards = [
    ["MRR", money(report.mrrCents)],
    ["ARR", money(report.arrCents)],
    ["Paying companies", String(report.payingCompanies)],
    ["Comped companies", String(report.compedCompanies)],
    ["Trialing / free", String(report.trialingFree)],
    ["New paying", String(report.newPaying)],
    ["Churned companies", String(report.churnedCompanies)],
    ["Logo churn", formatPercent(report.logoChurn)],
    ["Revenue churn", formatPercent(report.revenueChurn)],
    ["Signup to paid", formatPercent(report.conversion)],
    ["ARPA", money(report.arpaCents)],
  ];
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Worqtra platform"
        title="Metrics"
        description="Subscription revenue for Worqtra. Comped companies stay at $0 and are counted separately from MRR."
      />
      <form className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-paper p-4" action="/master/metrics">
        <label className="text-sm">
          From
          <input className="mt-1 block h-10 rounded-lg border border-line px-3" type="date" name="from" defaultValue={range.from} />
        </label>
        <label className="text-sm">
          To
          <input className="mt-1 block h-10 rounded-lg border border-line px-3" type="date" name="to" defaultValue={range.to} />
        </label>
        <button className="h-10 rounded-full bg-copper px-4 text-sm text-white" type="submit">Apply range</button>
        <a className="inline-flex h-10 items-center rounded-full border border-line px-4 text-sm" href={exportHref}>Export CSV</a>
      </form>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-line bg-paper p-4">
            <p className="text-xs uppercase tracking-wide text-stone-500">{label}</p>
            <p className="font-serif text-3xl">{value}</p>
          </div>
        ))}
      </div>
      <section className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="font-serif text-2xl">Plan mix</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-3">
          {report.planMix.map((row) => (
            <li key={row.plan} className="rounded-xl bg-stone-50 px-3 py-2 text-sm">
              <p className="font-medium">{row.name}</p>
              <p>{row.companies} paying · {money(row.mrrCents)}</p>
            </li>
          ))}
        </ul>
      </section>
      <MetricsChart points={report.trend} />
    </div>
  );
}
