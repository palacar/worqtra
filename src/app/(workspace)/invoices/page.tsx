import Link from "next/link";
import { ClickableRow } from "@/components/clickable-row";
import { ListPager } from "@/components/list-pager";
import { ListToolbar } from "@/components/list-toolbar";
import { PageHeader } from "@/components/page-header";
import { SortHeader } from "@/components/sort-header";
import { StatusBadge } from "@/components/status-badge";
import { SuspendedCreateNotice } from "@/components/suspended-create-notice";
import { invoiceDisplayStatus } from "@/lib/billing-math";
import { formatWhen } from "@/lib/dates";
import { money } from "@/lib/format";
import { OFFICE_LIST_LABELS } from "@/lib/list-labels";
import { parseListQuery } from "@/lib/list-query";
import { listInvoicesPage } from "@/server/list-pages";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Invoices" };

const STATUS_OPTIONS = [
  { value: "ALL", label: "All" },
  { value: "DRAFT", label: "Draft" },
  { value: "SENT", label: "Sent" },
  { value: "VIEWED", label: "Viewed" },
  { value: "OVERDUE", label: "Overdue" },
  { value: "PARTIAL", label: "Partially paid" },
  { value: "PAID", label: "Paid" },
  { value: "VOID", label: "Void" },
];

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer();
  const query = parseListQuery(await searchParams, { sort: "date", dir: "desc" });
  const [{ total, rows }, blocked] = await Promise.all([listInvoicesPage(viewer, query), createsBlocked(viewer)]);
  return (
    <div>
      <PageHeader
        eyebrow="Money"
        title={`All invoices (${total} ${total === 1 ? "result" : "results"})`}
        description="Send a branded invoice, watch when the client opens it, and record checks, cash, card, or ACH payments."
        action={blocked ? undefined : { href: "/invoices/new", label: "New invoice" }}
      />
      {blocked ? <div className="mb-4"><SuspendedCreateNotice /></div> : null}
      <ListToolbar path="/invoices" query={query} statusOptions={STATUS_OPTIONS} searchPlaceholder="Search invoices..." labels={OFFICE_LIST_LABELS} />
      <div className="hidden overflow-x-auto rounded-2xl border border-line bg-paper md:block">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-[#f8fafc] text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-3"><SortHeader path="/invoices" query={query} column="number" label="Number" /></th>
              <th className="px-4 py-3"><SortHeader path="/invoices" query={query} column="client" label="Client" /></th>
              <th className="px-4 py-3"><SortHeader path="/invoices" query={query} column="title" label="Title" /></th>
              <th className="px-4 py-3"><SortHeader path="/invoices" query={query} column="status" label="Status" /></th>
              <th className="px-4 py-3"><SortHeader path="/invoices" query={query} column="date" label="Due" defaultDir="desc" /></th>
              <th className="px-4 py-3 text-right"><SortHeader path="/invoices" query={query} column="total" label="Total" align="right" defaultDir="desc" /></th>
              <th className="px-4 py-3 text-right">Balance</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((invoice) => (
              <ClickableRow key={invoice.id} href={`/invoices/${invoice.id}`}>
                <td className="px-4 py-3 font-medium text-copper">{invoice.number}</td>
                <td className="px-4 py-3 font-semibold">{invoice.client.name}</td>
                <td className="px-4 py-3">{invoice.title}</td>
                <td className="px-4 py-3"><StatusBadge status={invoiceDisplayStatus(invoice)} /></td>
                <td className="px-4 py-3">{formatWhen(invoice.dueDate)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(invoice.totalCents)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(invoice.balanceCents)}</td>
              </ClickableRow>
            ))}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-stone-500">No invoices match these filters.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <ul className="space-y-3 md:hidden">
        {rows.map((invoice) => (
          <li key={invoice.id}>
            <Link href={`/invoices/${invoice.id}`} className="block rounded-2xl border border-line bg-paper p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold">{invoice.client.name}</p>
                <StatusBadge status={invoiceDisplayStatus(invoice)} />
              </div>
              <p className="mt-1 text-sm">{invoice.number} · {invoice.title}</p>
              <p className="mt-2 text-sm">Due {formatWhen(invoice.dueDate)}</p>
              <p className="mt-1 text-sm tabular-nums">{money(invoice.totalCents)} · Balance {money(invoice.balanceCents)}</p>
            </Link>
          </li>
        ))}
      </ul>
      <ListPager path="/invoices" query={query} total={total} label="Page" />
    </div>
  );
}
