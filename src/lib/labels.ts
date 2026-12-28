export const EXPENSE_CATEGORIES = [
  "Materials",
  "Fuel",
  "Dumpster",
  "Subcontractor",
  "Tools",
  "Permits",
  "Meals",
  "Other",
] as const;

export const STATUS_LABEL: Record<string, string> = {
  NEW: "New",
  ASSESSED: "Assessed",
  QUOTED: "Quoted",
  CONVERTED: "Converted",
  CHANGES_REQUESTED: "Changes requested",
  CLOSED: "Closed",
  LOST: "Lost",
  DRAFT: "Draft",
  SENT: "Sent",
  VIEWED: "Viewed",
  APPROVED: "Approved",
  DECLINED: "Declined",
  EXPIRED: "Expired",
  UNSCHEDULED: "Unscheduled",
  SCHEDULED: "Scheduled",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  CANCELED: "Canceled",
  PARTIAL: "Partially paid",
  PAID: "Paid",
  OVERDUE: "Overdue",
  VOID: "Void",
  OPEN: "Clocked in",
  SUBMITTED: "Needs review",
  REJECTED: "Rejected",
  ACTIVE: "Active",
  SUSPENDED: "Suspended",
  TRIALING: "Trial",
  PAST_DUE: "Past due",
  INCOMPLETE: "Incomplete",
  STUB: "Stub",
  STRIPE: "Stripe",
  STARTER: "Starter",
  GROWTH: "Growth",
  BUSINESS: "Business",
};

export function statusLabel(status: string) {
  return STATUS_LABEL[status] ?? status;
}

export const PAYMENT_LABEL: Record<string, string> = {
  CASH: "Cash",
  CHECK: "Check",
  CARD: "Card / ACH",
  ACH: "Card / ACH",
  ZELLE: "Zelle",
  VENMO: "Venmo",
  CASH_APP: "Cash App",
  PAYPAL: "PayPal",
  OTHER: "Other",
};
