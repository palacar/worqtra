import { estimateDisplayStatus, invoiceDisplayStatus, type EstimateStoredStatus, type InvoiceStoredStatus } from "@/lib/billing-math";
import { quoteFilterStatus } from "@/lib/quote-overview";

export const CLIENT_CARD_PAGE_SIZE = 10;

export type WorkKind = "request" | "quote" | "job" | "invoice";

export type WorkItem = {
  id: string;
  kind: WorkKind;
  href: string;
  label: string;
  title: string;
  propertyId: string | null;
  propertyStreet: string;
  dateLabel: "Created at" | "Due on" | "Scheduled for";
  date: string;
  createdAt: string;
  status: string;
  amountCents: number | null;
  balanceCents: number | null;
  bucket: "active" | "archived";
};

export type BillingRow = {
  id: string;
  kind: "invoice" | "payment";
  href: string;
  label: string;
  appliedTo: string;
  date: string;
  amountCents: number;
};

export function requestBucket(status: string): "active" | "archived" {
  return status === "CLOSED" || status === "LOST" || status === "CONVERTED" ? "archived" : "active";
}

export function quoteBucket(status: string): "active" | "archived" {
  return status === "DECLINED" || status === "CONVERTED" ? "archived" : "active";
}

export function jobBucket(status: string): "active" | "archived" {
  return status === "COMPLETED" || status === "CANCELED" ? "archived" : "active";
}

export function invoiceBucket(status: string): "active" | "archived" {
  return status === "PAID" || status === "VOID" ? "archived" : "active";
}

export function quoteWorkStatus(estimate: { status: EstimateStoredStatus; expiryDate: Date | null }, now = new Date()) {
  return quoteFilterStatus(estimateDisplayStatus(estimate, now));
}

export function invoiceWorkStatus(
  invoice: { status: InvoiceStoredStatus; dueDate: Date; balanceCents: number; totalCents: number },
  now = new Date(),
) {
  return invoiceDisplayStatus(invoice, now);
}

export function filterWorkOverview(
  items: WorkItem[],
  filters: { propertyId?: string; status?: string; kinds?: WorkKind[]; query?: string },
) {
  const kinds = filters.kinds?.length ? new Set(filters.kinds) : null;
  const status = filters.status || "ACTIVE";
  const needle = (filters.query || "").trim().toLowerCase();
  return items
    .filter((item) => {
      if (kinds && !kinds.has(item.kind)) return false;
      if (filters.propertyId && filters.propertyId !== "ALL" && item.propertyId !== filters.propertyId) return false;
      if (status === "ACTIVE" && item.bucket !== "active") return false;
      if (status === "ARCHIVED" && item.bucket !== "archived") return false;
      if (status !== "ALL" && status !== "ACTIVE" && status !== "ARCHIVED" && item.status !== status) return false;
      if (!needle) return true;
      return [item.label, item.title, item.propertyStreet, item.status].join(" ").toLowerCase().includes(needle);
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export function pageSlice<T>(items: T[], page: number, size = CLIENT_CARD_PAGE_SIZE) {
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / size) || 1);
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * size;
  return { page: current, pages, total, rows: items.slice(start, start + size), start: total === 0 ? 0 : start + 1, end: Math.min(start + size, total) };
}

export function showingLabel(start: number, end: number, total: number, noun: string) {
  if (total === 0) return `Showing 0 of 0 ${noun}`;
  return `Showing ${start}-${end} of ${total} ${noun}`;
}

export function billingRows(
  invoices: {
    id: string;
    number: string;
    status: string;
    issueDate: Date | string;
    createdAt: Date | string;
    totalCents: number;
    payments: { id: string; amountCents: number; receivedAt: Date | string }[];
  }[],
): BillingRow[] {
  const rows: BillingRow[] = [];
  for (const invoice of invoices) {
    if (invoice.status === "VOID") continue;
    rows.push({
      id: `invoice-${invoice.id}`,
      kind: "invoice",
      href: `/invoices/${invoice.id}`,
      label: `Invoice #${invoice.number.replace(/^INV-?/i, "")}`,
      appliedTo: "—",
      date: new Date(invoice.issueDate || invoice.createdAt).toISOString(),
      amountCents: invoice.totalCents,
    });
    for (const payment of invoice.payments) {
      rows.push({
        id: `payment-${payment.id}`,
        kind: "payment",
        href: `/invoices/${invoice.id}`,
        label: "Payment",
        appliedTo: `Invoice #${invoice.number.replace(/^INV-?/i, "")}`,
        date: new Date(payment.receivedAt).toISOString(),
        amountCents: -payment.amountCents,
      });
    }
  }
  return rows.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

export function documentNumber(number: string) {
  return number.replace(/^[A-Z]+-?/i, "") || number;
}
