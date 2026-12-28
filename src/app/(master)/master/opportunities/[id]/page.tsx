import { notFound } from "next/navigation";
import { MasterOpportunityControls } from "@/components/master-opportunity-controls";
import { OpportunityCountdown } from "@/components/opportunity-countdown";
import { OpportunityThread } from "@/components/opportunity-thread";
import { PageHeader } from "@/components/page-header";
import { money } from "@/lib/format";
import { getMasterOpportunity } from "@/server/opportunities";
import { eligibleVendors } from "@/server/vendor";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Work order" };

export default async function MasterOpportunityDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const opportunity = await getMasterOpportunity(viewer, (await params).id).catch(() => null);
  if (!opportunity) notFound();
  const vendors = await eligibleVendors(viewer);
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-6">
        <PageHeader eyebrow={opportunity.workOrderNumber} title={opportunity.title} description={`${opportunity.propertyAddress}, ${opportunity.city}, ${opportunity.state} ${opportunity.zip}`} />
        <div className="rounded-2xl border border-line bg-paper p-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-sand px-3 py-1 text-xs font-medium">{opportunity.status}</span>
            {opportunity.status === "OPEN" ? <OpportunityCountdown expiresAt={opportunity.expiresAt.toISOString()} /> : null}
            <span className="rounded-full bg-sand px-3 py-1 text-xs font-medium">{opportunity.liveStatus.label}</span>
            {opportunity.liveStatus.detail ? <span className="text-sm text-stone-600">{opportunity.liveStatus.detail}</span> : null}
          </div>
          <p className="mt-3 whitespace-pre-wrap text-sm">{opportunity.description}</p>
          <p className="mt-3 text-sm">
            {opportunity.trades.join(", ") || "Any trade"} · {opportunity.pricingMode === "FIXED_PAYOUT" ? money(opportunity.payoutCents ?? 0) : "Quote requested"}
          </p>
          {opportunity.acceptedCompany ? (
            <p className="mt-3 text-sm">
              Accepted by {opportunity.acceptedCompany.name}
              {opportunity.acceptedAt ? ` · ${opportunity.acceptedAt.toLocaleString("en-US", { timeZone: "America/Chicago" })}` : ""}
            </p>
          ) : null}
        </div>
        <div className="rounded-2xl border border-line bg-paper p-5">
          <h2 className="font-serif text-2xl">Sent to</h2>
          <ul className="mt-3 space-y-1 text-sm">
            {opportunity.targets.map((target) => (
              <li key={target.id}>
                {target.company.name} · {target.company.plan}
                {target.declinedAt ? " · declined" : ""}
                {target.revokedAt ? " · revoked" : ""}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-line bg-paper p-5">
          <OpportunityThread
            id={opportunity.id}
            messages={opportunity.messages.map((message) => ({
              id: message.id,
              senderRole: message.senderRole,
              body: message.body,
              createdAt: message.createdAt.toISOString(),
              senderName: message.sender.name,
            }))}
          />
        </div>
      </div>
      <MasterOpportunityControls id={opportunity.id} vendors={vendors.map((vendor) => ({ id: vendor.id, name: vendor.name }))} />
    </div>
  );
}
