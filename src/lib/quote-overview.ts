import { estimateDisplayStatus, type EstimateStoredStatus } from "@/lib/billing-math";

export type QuoteOverviewInput = {
  status: EstimateStoredStatus;
  expiryDate: Date | null;
  issueDate: Date;
  sentAt: Date | null;
  approvedAt: Date | null;
  updatedAt: Date;
  totalCents: number;
};

export function quoteOverview(estimates: QuoteOverviewInput[], now = new Date()) {
  const overview = { draft: 0, awaiting: 0, changes: 0, approved: 0 };
  for (const estimate of estimates) {
    const status = estimateDisplayStatus(estimate, now);
    if (status === "DRAFT") overview.draft += 1;
    else if (status === "SENT" || status === "VIEWED" || status === "EXPIRED") overview.awaiting += 1;
    else if (status === "CHANGES_REQUESTED") overview.changes += 1;
    else if (status === "APPROVED" || status === "CONVERTED") overview.approved += 1;
  }

  const cutoff = new Date(now.getTime() - 30 * 86_400_000);
  const sent = estimates.filter((estimate) => estimate.sentAt && estimate.sentAt >= cutoff);
  const converted = estimates.filter(
    (estimate) => estimate.status === "CONVERTED" && (estimate.approvedAt ?? estimate.updatedAt) >= cutoff,
  );
  const conversionRate = sent.length === 0 ? 0 : converted.length / sent.length;

  return {
    overview,
    conversionRate,
    sentCount: sent.length,
    sentCents: sent.reduce((sum, estimate) => sum + estimate.totalCents, 0),
    convertedCount: converted.length,
    convertedCents: converted.reduce((sum, estimate) => sum + estimate.totalCents, 0),
  };
}

export function quoteFilterStatus(status: EstimateStoredStatus | "EXPIRED") {
  if (status === "SENT" || status === "VIEWED" || status === "EXPIRED") return "AWAITING";
  if (status === "APPROVED" || status === "CONVERTED") return "APPROVED";
  return status;
}
