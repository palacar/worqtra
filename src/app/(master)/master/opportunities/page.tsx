import Link from "next/link";
import { OpportunityCountdown } from "@/components/opportunity-countdown";
import { PageHeader } from "@/components/page-header";
import { listMasterOpportunities } from "@/server/opportunities";
import { requireMasterViewer } from "@/server/viewer";

export const metadata = { title: "Work orders" };

export default async function MasterOpportunitiesPage() {
  const viewer = await requireMasterViewer("workOrders");
  const opportunities = await listMasterOpportunities(viewer);
  return (
    <div>
      <PageHeader
        eyebrow="Worqtra platform"
        title="Work orders"
        description="Dispatch timed work opportunities to approved vendors and track who accepts."
        action={{ href: "/master/opportunities/new", label: "New work order" }}
      />
      <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-3">Work order</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Sent to</th>
              <th className="px-4 py-3">Accepted by</th>
              <th className="px-4 py-3">Timer</th>
            </tr>
          </thead>
          <tbody>
            {opportunities.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-stone-500" colSpan={5}>
                  No work orders yet.
                </td>
              </tr>
            ) : (
              opportunities.map((item) => (
                <tr key={item.id} className="border-t border-line">
                  <td className="px-4 py-3">
                    <Link href={`/master/opportunities/${item.id}`} className="text-copper">
                      {item.workOrderNumber} · {item.title}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{item.status}</td>
                  <td className="px-4 py-3">{item._count.targets}</td>
                  <td className="px-4 py-3">{item.acceptedCompany?.name ?? "—"}</td>
                  <td className="px-4 py-3">{item.status === "OPEN" ? <OpportunityCountdown expiresAt={item.expiresAt.toISOString()} /> : "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
