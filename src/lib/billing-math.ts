import { daysPastDue } from "@/lib/dates";

export type LineInput = {
  description: string;
  quantity: number;
  unitPriceCents: number;
  taxable: boolean;
};

export type DiscountType = "NONE" | "PERCENT" | "FIXED";

export function lineAmountCents(line: Pick<LineInput, "quantity" | "unitPriceCents">) {
  return Math.round(line.quantity * line.unitPriceCents);
}

export function computeTotals(input: {
  lines: LineInput[];
  taxPercent: number;
  discountType: DiscountType;
  discountPercent?: number;
  discountCents?: number;
}) {
  const subtotalCents = input.lines.reduce((sum, line) => sum + lineAmountCents(line), 0);
  let discountTotalCents = 0;
  if (input.discountType === "PERCENT") {
    const percent = Math.min(100, Math.max(0, input.discountPercent ?? 0));
    discountTotalCents = Math.round(subtotalCents * (percent / 100));
  } else if (input.discountType === "FIXED") {
    discountTotalCents = Math.min(subtotalCents, Math.max(0, Math.round(input.discountCents ?? 0)));
  }
  const taxableCents = input.lines
    .filter((line) => line.taxable)
    .reduce((sum, line) => sum + lineAmountCents(line), 0);
  const ratio = subtotalCents === 0 ? 0 : (subtotalCents - discountTotalCents) / subtotalCents;
  const taxableAfterDiscount = Math.round(taxableCents * ratio);
  const taxCents = Math.round(taxableAfterDiscount * (Math.max(0, input.taxPercent) / 100));
  const totalCents = subtotalCents - discountTotalCents + taxCents;
  return { subtotalCents, discountTotalCents, taxCents, totalCents };
}

export type InvoiceStoredStatus = "DRAFT" | "SENT" | "VIEWED" | "PARTIAL" | "PAID" | "VOID";
export type InvoiceDisplayStatus = InvoiceStoredStatus | "OVERDUE";

export function invoiceDisplayStatus(
  invoice: {
    status: InvoiceStoredStatus;
    dueDate: Date;
    balanceCents: number;
    totalCents: number;
  },
  now = new Date(),
): InvoiceDisplayStatus {
  if (invoice.status === "VOID") return "VOID";
  if (invoice.status === "DRAFT") return "DRAFT";
  if (invoice.totalCents > 0 && invoice.balanceCents <= 0) return "PAID";
  if (invoice.status === "PAID") return "PAID";
  if (invoice.balanceCents > 0 && daysPastDue(invoice.dueDate, now) > 0) return "OVERDUE";
  if (invoice.balanceCents > 0 && invoice.balanceCents < invoice.totalCents) return "PARTIAL";
  if (invoice.status === "VIEWED") return "VIEWED";
  if (invoice.status === "PARTIAL") return "PARTIAL";
  return "SENT";
}

export type EstimateStoredStatus =
  | "DRAFT"
  | "SENT"
  | "VIEWED"
  | "CHANGES_REQUESTED"
  | "APPROVED"
  | "DECLINED"
  | "CONVERTED";

export function estimateDisplayStatus(
  estimate: { status: EstimateStoredStatus; expiryDate: Date | null },
  now = new Date(),
): EstimateStoredStatus | "EXPIRED" {
  if (
    (estimate.status === "SENT" || estimate.status === "VIEWED" || estimate.status === "CHANGES_REQUESTED") &&
    estimate.expiryDate &&
    daysPastDue(estimate.expiryDate, now) > 0
  ) {
    return "EXPIRED";
  }
  return estimate.status;
}

export function agingBucket(days: number): "current" | "1-30" | "31-60" | "61-90" | "90+" {
  if (days <= 0) return "current";
  if (days <= 30) return "1-30";
  if (days <= 60) return "31-60";
  if (days <= 90) return "61-90";
  return "90+";
}

export function jobProfit(input: { invoicedCents: number; laborCents: number; expenseCents: number }) {
  const profitCents = input.invoicedCents - input.laborCents - input.expenseCents;
  const margin = input.invoicedCents === 0 ? null : profitCents / input.invoicedCents;
  return { profitCents, margin };
}

export function paymentStatus(totalCents: number, amountPaidCents: number): "PAID" | "PARTIAL" | "SENT" {
  const balance = totalCents - amountPaidCents;
  if (totalCents > 0 && balance <= 0) return "PAID";
  if (amountPaidCents > 0 && balance > 0) return "PARTIAL";
  return "SENT";
}
