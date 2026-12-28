import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { formatPercent, formatHours, money, oneParam } from "@/lib/format";
import { formatWhen } from "@/lib/dates";
import { PAYMENT_LABEL } from "@/lib/labels";
import { getReports } from "@/server/reports";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Books" };

export default async function BookkeepingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer();
  const params = await searchParams;
  const report = await getReports(viewer, oneParam(params.from), oneParam(params.to));
  const { pnl, range } = report;
  return (
    <div>
      <PageHeader
        eyebrow="Books"
        title="Bookkeeping"
        description="Cash profit uses payments received, approved labor, and approved expenses. Unpaid invoices stay in receivables."
      />
      <form className="mb-4 flex flex-wrap items-end gap-2 text-sm">
        <label>
          From
          <input type="date" name="from" defaultValue={range.from} className="mt-1 block h-10 rounded-lg border border-line bg-white px-3" />
        </label>
        <label>
          To
          <input type="date" name="to" defaultValue={range.to} className="mt-1 block h-10 rounded-lg border border-line bg-white px-3" />
        </label>
        <button className="h-10 rounded-lg bg-ink px-4 text-white">Apply</button>
      </form>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Tile label="Collected" value={money(pnl.collectedCents)} />
        <Tile label="Invoiced" value={money(pnl.invoicedCents)} />
        <Tile label="Labor" value={money(pnl.laborCents)} />
        <Tile label="Expenses" value={money(pnl.expenseCents)} />
        <Tile label="Net" value={money(pnl.netCents)} />
      </div>
      <section className="mt-6">
        <h2 className="font-serif text-2xl">Receivables aging</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-5">
          {report.aging.map((bucket) => (
            <div key={bucket.bucket} className="rounded-2xl border border-line bg-paper p-4">
              <p className="text-xs uppercase tracking-wide text-stone-500">{bucket.bucket}</p>
              <p className="font-serif text-2xl">{money(bucket.amountCents)}</p>
              <p className="text-xs text-stone-500">{bucket.count} invoices</p>
            </div>
          ))}
        </div>
      </section>
      <section className="mt-6">
        <h2 className="font-serif text-2xl">Profit by job</h2>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-paper">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-3">Job</th>
                <th className="px-4 py-3 text-right">Invoiced</th>
                <th className="px-4 py-3 text-right">Labor</th>
                <th className="px-4 py-3 text-right">Expenses</th>
                <th className="px-4 py-3 text-right">Profit</th>
                <th className="px-4 py-3 text-right">Margin</th>
              </tr>
            </thead>
            <tbody>
              {report.profitability.map((row) => (
                <tr key={row.id} className="border-t border-line">
                  <td className="px-4 py-3">
                    <Link className="text-copper" href={`/jobs/${row.id}`}>
                      {row.number}
                    </Link>{" "}
                    {row.title}
                    <p className="text-xs text-stone-500">{row.clientName}</p>
                  </td>
                  <td className="px-4 py-3 text-right">{money(row.invoicedCents)}</td>
                  <td className="px-4 py-3 text-right">{money(row.laborCents)}</td>
                  <td className="px-4 py-3 text-right">{money(row.expenseCents)}</td>
                  <td className="px-4 py-3 text-right">{money(row.profitCents)}</td>
                  <td className="px-4 py-3 text-right">{formatPercent(row.margin)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-stone-500">
          Unassigned labor {money(report.unassignedLabor)} · unassigned expenses {money(report.unassignedExpenses)} · hours below are on the labor report ({formatHours(report.labor.reduce((sum, row) => sum + row.hours, 0))}).
        </p>
      </section>
      <section className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-line bg-paper p-4">
          <h2 className="font-serif text-2xl">Payments</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {report.revenue.map((row) => (
              <li key={row.id} className="flex justify-between gap-3">
                <span>
                  {formatWhen(row.date)} · {row.invoiceNumber} · {row.clientName} · {PAYMENT_LABEL[row.method] ?? row.method}{row.reference ? ` · ${row.reference}` : ""}
                </span>
                <span>{money(row.amountCents)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-line bg-paper p-4">
          <h2 className="font-serif text-2xl">Expense ledger</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {report.expenses.map((row) => (
              <li key={row.id} className="flex justify-between gap-3">
                <span>
                  {formatWhen(row.date)} · {row.vendor} · {row.category} · {row.status}
                </span>
                <span>{money(row.amountCents)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-paper p-4">
      <p className="text-xs uppercase tracking-wide text-stone-500">{label}</p>
      <p className="font-serif text-2xl">{value}</p>
    </div>
  );
}
