import Link from "next/link";
import { notFound } from "next/navigation";
import { invoiceDisplayStatus } from "@/lib/billing-math";
import { formatWhen } from "@/lib/dates";
import { money, onBrandText } from "@/lib/format";
import { statusLabel } from "@/lib/labels";
import { getPortalDashboard, portalQuoteLabel } from "@/server/portal";
import { estimateDisplayStatus } from "@/lib/billing-math";

export const metadata = { title: "Client portal" };

export default async function PortalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await getPortalDashboard(token);
  if (!data) notFound();
  const { client, estimates, jobs, invoices } = data;
  return (
    <main className="mx-auto min-h-screen max-w-3xl bg-white px-4 py-8">
      <header className="mb-6 rounded-xl px-5 py-4" style={{ background: client.company.brandColor, color: onBrandText(client.company.brandColor) }}>
        <p className="text-xs uppercase tracking-[0.16em] opacity-80">Client portal</p>
        <h1 className="font-serif text-3xl">{client.company.name}</h1>
        <p className="mt-1 text-sm opacity-90">{client.name}</p>
      </header>

      <section className="rounded-xl border border-[#e2e8f0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <h2 className="font-serif text-2xl text-[#0f172a]">Quotes</h2>
        <ul className="mt-3 space-y-2">
          {estimates.map((estimate) => {
            const status = estimateDisplayStatus(estimate);
            return (
              <li key={estimate.id} className="flex items-center justify-between gap-3 rounded-lg border border-[#e2e8f0] px-3 py-2 text-sm">
                <Link className="font-medium text-copper" href={`/portal/${token}/quotes/${estimate.id}`}>
                  {estimate.number} · {estimate.title}
                </Link>
                <span className="text-[#64748b]">{portalQuoteLabel(status)}</span>
              </li>
            );
          })}
          {estimates.length === 0 ? <li className="text-sm text-[#64748b]">No quotes yet.</li> : null}
        </ul>
      </section>

      <section className="mt-4 rounded-xl border border-[#e2e8f0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <h2 className="font-serif text-2xl text-[#0f172a]">Jobs</h2>
        <ul className="mt-3 space-y-3">
          {jobs.map((job) => (
            <li key={job.id} className="rounded-lg border border-[#e2e8f0] px-3 py-2 text-sm">
              <p className="font-medium text-[#0f172a]">
                {job.number} · {job.title}
              </p>
              <p className="text-[#64748b]">{statusLabel(job.status)}</p>
              {job.visits[0] ? <p className="text-[#64748b]">Next visit {formatWhen(job.visits[0].startsAt, true)}</p> : <p className="text-[#64748b]">No visit scheduled yet.</p>}
            </li>
          ))}
          {jobs.length === 0 ? <li className="text-sm text-[#64748b]">No jobs yet.</li> : null}
        </ul>
      </section>

      <section className="mt-4 rounded-xl border border-[#e2e8f0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <h2 className="font-serif text-2xl text-[#0f172a]">Invoices</h2>
        <ul className="mt-3 space-y-2">
          {invoices.map((invoice) => (
            <li key={invoice.id} className="flex items-center justify-between gap-3 rounded-lg border border-[#e2e8f0] px-3 py-2 text-sm">
              <div>
                <p className="font-medium text-[#0f172a]">{invoice.number}</p>
                <p className="text-[#64748b]">
                  {statusLabel(invoiceDisplayStatus(invoice))} · {money(invoice.balanceCents)} due
                </p>
              </div>
              {invoice.balanceCents > 0 ? (
                <Link className="text-copper" href={`/p/i/${invoice.publicToken}`}>
                  Pay
                </Link>
              ) : (
                <span className="text-[#64748b]">Paid</span>
              )}
            </li>
          ))}
          {invoices.length === 0 ? <li className="text-sm text-[#64748b]">No invoices yet.</li> : null}
        </ul>
      </section>
      <p className="mt-6 text-center text-xs text-stone-400">Powered by Worqtra</p>
    </main>
  );
}
