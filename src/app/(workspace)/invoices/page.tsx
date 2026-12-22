import Link from "next/link";
import { ListSearch } from "@/components/list-search";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { invoiceDisplayStatus } from "@/lib/billing-math";
import { formatWhen } from "@/lib/dates";
import { money } from "@/lib/format";
import { moneySearchText } from "@/lib/search-match";
import { listInvoices } from "@/server/invoices";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";
import { SuspendedCreateNotice } from "@/components/suspended-create-notice";

export const metadata = { title: "Invoices" };

export default async function InvoicesPage() {
  const viewer = await requireViewer();
  const invoices = await listInvoices(viewer);
  const blocked = await createsBlocked(viewer);
  return (
    <div>
      <PageHeader
        eyebrow="Money"
        title="Invoices"
        description="Send a branded invoice, watch when the client opens it, and record checks, cash, or a simulated card payment."
        action={blocked ? undefined : { href: "/invoices/new", label: "New invoice" }}
      />
      {blocked ? <div className="mb-4"><SuspendedCreateNotice /></div> : null}
      <ListSearch targetId="invoices-list" placeholder="Search number, client, title, or amount" />
      <div id="invoices-list" className="overflow-x-auto rounded-2xl border border-line bg-paper">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-3">Number</th>
              <th className="px-4 py-3">Client</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Due</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3 text-right">Balance</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((invoice) => (
              <tr
                key={invoice.id}
                className="border-t border-line"
                data-search={`${invoice.number} ${invoice.client.name} ${invoice.title} ${moneySearchText(invoice.totalCents)}`}
                data-amount={invoice.totalCents}
              >
                <td className="px-4 py-3">
                  <Link className="font-medium text-copper" href={`/invoices/${invoice.id}`}>
                    {invoice.number}
                  </Link>
                </td>
                <td className="px-4 py-3">{invoice.client.name}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={invoiceDisplayStatus(invoice)} />
                </td>
                <td className="px-4 py-3">{formatWhen(invoice.dueDate)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(invoice.totalCents)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(invoice.balanceCents)}</td>
              </tr>
            ))}
            {invoices.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-stone-500">
                  No invoices yet.
                </td>
              </tr>
            ) : (
              <tr data-search-empty hidden>
                <td colSpan={6} className="px-4 py-8 text-center text-stone-500">
                  No matches
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
