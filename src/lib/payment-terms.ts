import { addDateKey } from "@/lib/dates";

export const PAYMENT_TERMS = [
  { value: "DUE_ON_RECEIPT", label: "Due upon receipt" },
  { value: "NET_7", label: "Net 7" },
  { value: "NET_15", label: "Net 15" },
  { value: "NET_30", label: "Net 30" },
  { value: "NET_45", label: "Net 45" },
  { value: "NET_60", label: "Net 60" },
  { value: "END_OF_MONTH", label: "End of the month" },
  { value: "CUSTOM", label: "Custom date" },
] as const;

export type PaymentTerms = (typeof PAYMENT_TERMS)[number]["value"];

export function paymentTermsLabel(value: string | null | undefined) {
  return PAYMENT_TERMS.find((item) => item.value === value)?.label ?? "Net 30";
}

export function normalizePaymentTerms(value: string | null | undefined, fallback = "NET_30") {
  return PAYMENT_TERMS.some((item) => item.value === value) ? (value as string) : fallback;
}

export function dueDateForTerms(issueDate: string, terms: string, customDate?: string | null) {
  if (terms === "CUSTOM") return customDate || issueDate;
  if (terms === "DUE_ON_RECEIPT") return issueDate;
  if (terms === "NET_7") return addDateKey(issueDate, 7);
  if (terms === "NET_15") return addDateKey(issueDate, 15);
  if (terms === "NET_45") return addDateKey(issueDate, 45);
  if (terms === "NET_60") return addDateKey(issueDate, 60);
  if (terms === "END_OF_MONTH") {
    const [year, month] = issueDate.split("-").map(Number);
    const last = new Date(Date.UTC(year!, month!, 0)).getUTCDate();
    return `${year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
  }
  return addDateKey(issueDate, 30);
}

export function resolvedPaymentTerms(clientTerms: string | null | undefined, companyTerms: string | null | undefined) {
  return normalizePaymentTerms(clientTerms || companyTerms || "NET_30");
}
