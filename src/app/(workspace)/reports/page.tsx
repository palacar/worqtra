import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { formatHours, formatPercent, money, oneParam } from "@/lib/format";
import { formatWhen } from "@/lib/dates";
import { PAYMENT_LABEL } from "@/lib/labels";
import { getReports } from "@/server/reports";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Reports" };

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer();
  const params = await searchParams;
  const from = oneParam(params.from);
  const to = oneParam(params.to);
  const report = await getReports(viewer, from, to);
  const query = `from=${report.range.from}&to=${report.range.to}`;
  return (
    <div>
      <PageHeader eyebrow="Reports" title="How the work paid" description="Filter by date, then export the same numbers as CSV." />
      <form className="mb-6 flex flex-wrap items-end gap-2">
        <label className="text-sm">
          From
          <input type="date" name="from" defaultValue={report.range.from} className="mt-1 block h-10 rounded-lg border border-line bg-white px-3" />
        </label>
        <label className="text-sm">
          To
          <input type="date" name="to" defaultValue={report.range.to} className="mt-1 block h-10 rounded-lg border border-line bg-white px-3" />
        </label>
        <button className="h-10 rounded-lg bg-copper px-4 text-sm text-white">Update</button>
      </form>
      <div className="grid gap-4">
        <ReportCard title="Revenue" href={`/api/reports/export?report=revenue&${query}`} note="Payments received in the range.">
          <SimpleTable
            headers={["Date", "Invoice", "Client", "Method", "Reference", "Amount"]}
            rows={report.revenue.map((row) => [formatWhen(row.date), row.invoiceNumber, row.clientName, PAYMENT_LABEL[row.method] ?? row.method, row.reference || "—", money(row.amountCents)])}
          />
        </ReportCard>
        <ReportCard title="Outstanding invoices" href={`/api/reports/export?report=outstanding&${query}`} note="Open balances issued on or before the end date.">
          <SimpleTable
            headers={["Invoice", "Client", "Due", "Bucket", "Balance"]}
            rows={report.outstanding.map((row) => [row.number, row.clientName, formatWhen(row.dueDate), row.bucket, money(row.balanceCents)])}
          />
        </ReportCard>
        <ReportCard title="Job profitability" href={`/api/reports/export?report=profit&${query}`} note="Invoiced revenue minus approved labor and expenses in the range.">
          <SimpleTable
            headers={["Job", "Client", "Invoiced", "Labor", "Expenses", "Profit", "Margin"]}
            rows={report.profitability.map((row) => [row.number, row.clientName, money(row.invoicedCents), money(row.laborCents), money(row.expenseCents), money(row.profitCents), formatPercent(row.margin)])}
          />
        </ReportCard>
        <ReportCard title="Labor hours" href={`/api/reports/export?report=labor&${query}`}>
          <SimpleTable
            headers={["Person", "Job", "Hours", "Cost", "Status"]}
            rows={report.labor.map((row) => [row.person, row.job, formatHours(row.hours), money(row.costCents), row.status])}
          />
        </ReportCard>
        <ReportCard title="Expenses by category" href={`/api/reports/export?report=expenses&${query}`}>
          <SimpleTable
            headers={["Category", "Amount"]}
            rows={report.expensesByCategory.map((row) => [row.category, money(row.amountCents)])}
          />
        </ReportCard>
      </div>
    </div>
  );
}

function ReportCard({ title, href, note, children }: { title: string; href: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-paper p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-serif text-2xl">{title}</h2>
          {note ? <p className="text-xs text-stone-500">{note}</p> : null}
        </div>
        <Link className="text-sm text-copper" href={href}>
          Export CSV
        </Link>
      </div>
      {children}
    </section>
  );
}

function SimpleTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
          <tr>
            {headers.map((header) => (
              <th key={header} className="py-2 pr-3">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t border-line">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="py-2 pr-3">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 ? (
            <tr>
              <td className="py-4 text-stone-500" colSpan={headers.length}>
                Nothing in this range.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
