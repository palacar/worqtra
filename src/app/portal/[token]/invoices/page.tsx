import Link from "next/link";
import { notFound } from "next/navigation";
import { PortalSearch } from "@/components/portal-search";
import { invoiceDisplayStatus } from "@/lib/billing-math";
import { formatWhen } from "@/lib/dates";
import { money } from "@/lib/format";
import { portalAddress } from "@/lib/portal-format";
import { getPortalDashboard } from "@/server/portal";

export const metadata = { title: "Invoices" };

export default async function PortalInvoicesPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await getPortalDashboard(token);
  if (!data) notFound();
  if (!data.client.company.portalInvoicesVisible) notFound();
  const groups = [
    { label: "Past due", rows: data.invoices.filter((invoice) => invoiceDisplayStatus(invoice) === "OVERDUE") },
    {
      label: "Awaiting payment",
      rows: data.invoices.filter((invoice) => {
        const status = invoiceDisplayStatus(invoice);
        return invoice.balanceCents > 0 && status !== "OVERDUE" && status !== "PAID";
      }),
    },
    { label: "Paid", rows: data.invoices.filter((invoice) => invoice.balanceCents <= 0 || invoiceDisplayStatus(invoice) === "PAID") },
  ];
  return (
    <div>
      <h1 className="font-serif text-3xl">Your invoices</h1>
      <p className="mt-1 mb-4 text-sm text-[#64748b]">Balances, due dates, and payment links.</p>
      <PortalSearch placeholder="Search address, invoice number, title, or work order" />
      {groups.map((group) =>
        group.rows.length === 0 ? null : (
          <section key={group.label} className="mb-6">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.14em] text-[#64748b]">{group.label}</h2>
            <ul className="space-y-3">
              {group.rows.map((invoice) => {
                const address = portalAddress(invoice.property);
                return (
                  <li key={invoice.id} data-portal-card data-search={`${invoice.number} ${invoice.title} ${address} ${invoice.job?.number ?? ""}`}>
                    <Link
                      href={`/portal/${token}/invoices/${invoice.id}`}
                      className="flex items-start justify-between gap-4 rounded-xl border border-[#e2e8f0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300"
                    >
                      <span>
                        <span className="block font-medium">{invoice.title}</span>
                        <span className="mt-1 block text-sm text-[#0f172a]">#{invoice.number}</span>
                        <span className="mt-1 block text-sm text-[#64748b]">
                          Sent {formatWhen(invoice.sentAt ?? invoice.issueDate)} | Due {formatWhen(invoice.dueDate)}
                        </span>
                        <span className="mt-1 block text-sm text-[#64748b]">{address}</span>
                      </span>
                      <span className="shrink-0 font-medium tabular-nums">{money(invoice.totalCents)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ),
      )}
      {data.invoices.length === 0 ? <p className="text-sm text-[#64748b]">No invoices yet.</p> : null}
      <p data-portal-empty hidden className="text-sm text-[#64748b]">
        No invoices match that search.
      </p>
    </div>
  );
}
