import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { QuotesMoreActions } from "@/components/quotes-more-actions";
import { EstimateMoreMenu } from "@/components/record-menus";
import { quoteEmailDraft } from "@/lib/email-templates";
import { QuotesToolbar } from "@/components/quotes-toolbar";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { estimateDisplayStatus } from "@/lib/billing-math";
import { dateKeyFromUtcNoon, formatWhen } from "@/lib/dates";
import { money } from "@/lib/format";
import { quoteFilterStatus, quoteOverview } from "@/lib/quote-overview";
import { moneySearchText } from "@/lib/search-match";
import { listEstimates } from "@/server/estimates";
import { createsBlocked } from "@/server/scope";
import { appBaseUrl } from "@/server/url";
import { requireViewer } from "@/server/viewer";
import { SuspendedCreateNotice } from "@/components/suspended-create-notice";

export const metadata = { title: "Quotes" };

export default async function EstimatesPage() {
  const viewer = await requireViewer();
  const estimates = await listEstimates(viewer);
  const stats = quoteOverview(estimates);
  const blocked = await createsBlocked(viewer);
  const baseUrl = await appBaseUrl();
  return (
    <div>
      <PageHeader
        eyebrow="Money"
        title="Quotes"
        description="Drafts, sent quotes, and approvals. Clients open a private link to accept or decline."
        actions={
          blocked ? null : (
            <>
              <Button asChild>
                <Link href="/estimates/new">New Quote</Link>
              </Button>
              <QuotesMoreActions />
            </>
          )
        }
      />
      {blocked ? <div className="mb-4"><SuspendedCreateNotice /></div> : null}
      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <OverviewCard
          title="Overview"
          accent="#9a3412"
          rows={[
            { label: "Draft", value: String(stats.overview.draft) },
            { label: "Awaiting response", value: String(stats.overview.awaiting) },
            { label: "Changes requested", value: String(stats.overview.changes) },
            { label: "Approved", value: String(stats.overview.approved) },
          ]}
        />
        <SummaryCard title="Conversion rate" hint="Past 30 days" value={`${Math.round(stats.conversionRate * 100)}%`} accent="#0369a1" />
        <SummaryCard
          title="Sent"
          hint="Past 30 days"
          value={String(stats.sentCount)}
          detail={money(stats.sentCents)}
          accent="#1f6b4a"
        />
        <SummaryCard
          title="Converted"
          hint="Past 30 days"
          value={String(stats.convertedCount)}
          detail={money(stats.convertedCents)}
          accent="#4338ca"
        />
      </div>
      <QuotesToolbar targetId="estimates-list" />
      <div id="estimates-list" className="overflow-x-auto rounded-2xl border border-line bg-paper">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-[#f8fafc] text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-3">Number</th>
              <th className="px-4 py-3">Client</th>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Issued</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3 text-right"> </th>
            </tr>
          </thead>
          <tbody>
            {estimates.map((estimate) => {
              const status = estimateDisplayStatus(estimate);
              return (
                <tr
                  key={estimate.id}
                  className="border-t border-line"
                  data-search={`${estimate.number} ${estimate.client.name} ${estimate.title} ${moneySearchText(estimate.totalCents)}`}
                  data-amount={estimate.totalCents}
                  data-status={quoteFilterStatus(status)}
                  data-date={dateKeyFromUtcNoon(estimate.issueDate)}
                >
                  <td className="px-4 py-3">
                    <Link className="font-medium text-copper" href={`/estimates/${estimate.id}`}>
                      {estimate.number}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{estimate.client.name}</td>
                  <td className="px-4 py-3">{estimate.title}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={status} />
                      {estimate.quoteMessages.length > 0 ? <span className="text-xs font-medium text-copper">New message</span> : null}
                      {estimate.signedAt ? <span className="text-xs text-moss">Signed</span> : null}
                    </div>
                  </td>
                  <td className="px-4 py-3">{formatWhen(estimate.issueDate)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{money(estimate.totalCents)}</td>
                  <td className="px-4 py-3 text-right">
                    <EstimateMoreMenu
                      estimateId={estimate.id}
                      portalHref={`${baseUrl}/portal/${estimate.client.portalToken}/quotes/${estimate.id}`}
                      createsBlocked={blocked}
                      email={{
                        number: estimate.number,
                        clientName: estimate.client.name,
                        defaultTo: estimate.client.email,
                        ...quoteEmailDraft(estimate.company, {
                          clientName: estimate.client.name,
                          number: estimate.number,
                          totalCents: estimate.totalCents,
                          issueDate: estimate.issueDate,
                        }),
                      }}
                    />
                  </td>
                </tr>
              );
            })}
            {estimates.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-stone-500">
                  No quotes yet.
                </td>
              </tr>
            ) : (
              <tr data-search-empty hidden>
                <td colSpan={7} className="px-4 py-8 text-center text-stone-500">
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

function OverviewCard({
  title,
  rows,
  accent,
}: {
  title: string;
  rows: { label: string; value: string }[];
  accent: string;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-[#e2e8f0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <span className="block h-[3px]" style={{ background: accent }} />
      <div className="p-4">
        <h2 className="text-xs font-medium uppercase tracking-[0.14em] text-[#64748b]">{title}</h2>
        <dl className="mt-3 space-y-1.5 text-sm">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-3">
              <dt className="text-[#64748b]">{row.label}</dt>
              <dd className="font-medium tabular-nums text-[#0f172a]">{row.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function SummaryCard({
  title,
  hint,
  value,
  detail,
  accent,
}: {
  title: string;
  hint: string;
  value: string;
  detail?: string;
  accent: string;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-[#e2e8f0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <span className="block h-[3px]" style={{ background: accent }} />
      <div className="p-4">
        <h2 className="text-xs font-medium uppercase tracking-[0.14em] text-[#64748b]">{title}</h2>
        <p className="mt-2 font-serif text-3xl text-[#0f172a]">{value}</p>
        {detail ? <p className="mt-1 text-sm font-medium text-[#0f172a]">{detail}</p> : null}
        <p className="mt-1 text-sm text-[#64748b]">{hint}</p>
      </div>
    </section>
  );
}
