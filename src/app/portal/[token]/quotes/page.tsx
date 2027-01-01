import Link from "next/link";
import { notFound } from "next/navigation";
import { PortalSearch } from "@/components/portal-search";
import { estimateDisplayStatus } from "@/lib/billing-math";
import { formatWhen } from "@/lib/dates";
import { money } from "@/lib/format";
import { portalAddress } from "@/lib/portal-format";
import { getPortalDashboard, portalQuoteLabel } from "@/server/portal";

export const metadata = { title: "Quotes" };

const GROUPS = [
  { id: "awaiting", label: "Awaiting response" },
  { id: "changes", label: "Changes requested" },
  { id: "approved", label: "Approved" },
  { id: "declined", label: "Declined" },
] as const;

function groupFor(status: string) {
  if (status === "CHANGES_REQUESTED") return "changes";
  if (status === "APPROVED" || status === "CONVERTED") return "approved";
  if (status === "DECLINED") return "declined";
  return "awaiting";
}

export default async function PortalQuotesPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await getPortalDashboard(token);
  if (!data) notFound();
  if (!data.client.company.portalQuotesVisible) notFound();
  return (
    <div>
      <h1 className="font-serif text-3xl">Your quotes</h1>
      <p className="mt-1 mb-4 text-sm text-[#64748b]">Open a quote to approve, decline, or message the office.</p>
      <PortalSearch placeholder="Search address, quote number, title, or work order" />
      {GROUPS.map((group) => {
        const quotes = data.estimates.filter((estimate) => groupFor(estimateDisplayStatus(estimate)) === group.id);
        if (quotes.length === 0) return null;
        return (
          <section key={group.id} className="mb-6">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.14em] text-[#64748b]">{group.label}</h2>
            <ul className="space-y-3">
              {quotes.map((estimate) => {
                const address = portalAddress(estimate.property);
                return (
                  <li key={estimate.id} data-portal-card data-search={`${estimate.number} ${estimate.title} ${address} ${estimate.job?.number ?? ""}`}>
                    <Link
                      href={`/portal/${token}/quotes/${estimate.id}`}
                      className="flex items-start justify-between gap-4 rounded-xl border border-[#e2e8f0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300"
                    >
                      <span>
                        <span className="block font-medium">Quote #{estimate.number}</span>
                        <span className="mt-1 block text-sm text-[#0f172a]">{estimate.title}</span>
                        <span className="mt-1 block text-sm text-[#64748b]">Sent {formatWhen(estimate.sentAt ?? estimate.issueDate)}</span>
                        <span className="mt-1 block text-sm text-[#64748b]">{address}</span>
                        <span className="mt-1 block text-xs text-[#64748b]">{portalQuoteLabel(estimateDisplayStatus(estimate))}</span>
                      </span>
                      <span className="shrink-0 font-medium tabular-nums">{money(estimate.totalCents)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {data.estimates.length === 0 ? <p className="text-sm text-[#64748b]">No quotes yet.</p> : null}
      <p data-portal-empty hidden className="text-sm text-[#64748b]">
        No quotes match that search.
      </p>
    </div>
  );
}
