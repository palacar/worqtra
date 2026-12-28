import Link from "next/link";
import { notFound } from "next/navigation";
import { OpportunityThread } from "@/components/opportunity-thread";
import { PageHeader } from "@/components/page-header";
import { money } from "@/lib/format";
import { getCompanyOpportunity } from "@/server/opportunities";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Work order" };

export default async function OpportunityDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const opportunity = await getCompanyOpportunity(viewer, (await params).id).catch(() => null);
  if (!opportunity) notFound();
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={opportunity.workOrderNumber} title={opportunity.title} description={`${opportunity.propertyAddress}, ${opportunity.city}, ${opportunity.state} ${opportunity.zip}`} />
      <div className="rounded-2xl border border-line bg-paper p-5">
        <p className="text-sm text-stone-600">
          {opportunity.status} · {opportunity.liveStatus.label}
          {opportunity.liveStatus.detail ? ` · ${opportunity.liveStatus.detail}` : ""}
        </p>
        <p className="mt-3 whitespace-pre-wrap text-sm">{opportunity.description}</p>
        <p className="mt-3 text-sm font-medium">
          Vendor Contract Price: {opportunity.pricingMode === "FIXED_PAYOUT" ? money(opportunity.payoutCents ?? 0) : opportunity.payoutCents != null ? money(opportunity.payoutCents) : "Quote requested"}
        </p>
        {opportunity.linkedJobId ? (
          <Link href={`/jobs/${opportunity.linkedJobId}`} className="mt-4 inline-block text-sm text-copper">
            Open Job / Schedule
          </Link>
        ) : null}
      </div>
      {opportunity.accepted ? (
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
      ) : null}
    </div>
  );
}
