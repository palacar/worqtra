import { notFound } from "next/navigation";
import { MasterOpportunityControls } from "@/components/master-opportunity-controls";
import { MasterOpportunityPricing } from "@/components/master-opportunity-pricing";
import { OpportunityCountdown } from "@/components/opportunity-countdown";
import { OpportunityThread } from "@/components/opportunity-thread";
import { PageHeader } from "@/components/page-header";
import { money } from "@/lib/format";
import { getMasterOpportunity } from "@/server/opportunities";
import { eligibleVendors } from "@/server/vendor";
import { hasMasterAbility } from "@/lib/guards";
import { requireMasterViewer } from "@/server/viewer";

export const metadata = { title: "Work order" };

export default async function MasterOpportunityDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireMasterViewer("workOrders");
  const opportunity = await getMasterOpportunity(viewer, (await params).id).catch(() => null);
  if (!opportunity) notFound();
  const vendors = await eligibleVendors(viewer);
  const canSeeClientPricing = hasMasterAbility(viewer, "clientPricing");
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
          <p className="mt-3 text-sm">{opportunity.trades.join(", ") || "Any trade"}</p>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
            {canSeeClientPricing ? (
              <div>
                <dt className="text-xs uppercase tracking-wide text-stone-500">Client / Proposal Price (Master only)</dt>
                <dd className="font-medium">{!("clientPriceCents" in opportunity) || opportunity.clientPriceCents == null ? "—" : money(opportunity.clientPriceCents)}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-xs uppercase tracking-wide text-stone-500">Vendor Contract Price</dt>
              <dd className="font-medium">{opportunity.payoutCents == null ? (opportunity.pricingMode === "REQUEST_QUOTE" ? "Quote requested" : "—") : money(opportunity.payoutCents)}</dd>
            </div>
            {canSeeClientPricing ? (
              <div>
                <dt className="text-xs uppercase tracking-wide text-stone-500">Net Margin</dt>
                <dd className="font-medium">{!("netMarginCents" in opportunity) || opportunity.netMarginCents == null ? "—" : money(opportunity.netMarginCents)}</dd>
              </div>
            ) : null}
          </dl>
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
      <div className="space-y-4">
        <MasterOpportunityPricing
          id={opportunity.id}
          clientPriceCents={canSeeClientPricing && "clientPriceCents" in opportunity ? opportunity.clientPriceCents ?? null : null}
          payoutCents={opportunity.payoutCents}
          canSeeClientPricing={canSeeClientPricing}
        />
        <MasterOpportunityControls id={opportunity.id} vendors={vendors.map((vendor) => ({ id: vendor.id, name: vendor.name }))} />
      </div>
    </div>
  );
}
