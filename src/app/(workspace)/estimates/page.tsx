import Link from "next/link";
import { ListSearch } from "@/components/list-search";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { estimateDisplayStatus } from "@/lib/billing-math";
import { formatWhen } from "@/lib/dates";
import { money } from "@/lib/format";
import { moneySearchText } from "@/lib/search-match";
import { listEstimates } from "@/server/estimates";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Estimates" };

export default async function EstimatesPage() {
  const viewer = await requireViewer();
  const estimates = await listEstimates(viewer);
  return (
    <div>
      <PageHeader eyebrow="Money" title="Estimates" description="Drafts, sent quotes, and approvals. Clients open a private link to accept or decline." action={{ href: "/estimates/new", label: "New estimate" }} />
      <ListSearch targetId="estimates-list" placeholder="Search number, client, title, or amount" />
      <div id="estimates-list" className="overflow-x-auto rounded-2xl border border-line bg-paper">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-3">Number</th>
              <th className="px-4 py-3">Client</th>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Issued</th>
              <th className="px-4 py-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {estimates.map((estimate) => (
              <tr
                key={estimate.id}
                className="border-t border-line"
                data-search={`${estimate.number} ${estimate.client.name} ${estimate.title} ${moneySearchText(estimate.totalCents)}`}
                data-amount={estimate.totalCents}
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
                    <StatusBadge status={estimateDisplayStatus(estimate)} />
                    {estimate.quoteMessages.length > 0 ? <span className="text-xs font-medium text-copper">New message</span> : null}
                    {estimate.signedAt ? <span className="text-xs text-moss">Signed</span> : null}
                  </div>
                </td>
                <td className="px-4 py-3">{formatWhen(estimate.issueDate)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(estimate.totalCents)}</td>
              </tr>
            ))}
            {estimates.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-stone-500">
                  No estimates yet.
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
