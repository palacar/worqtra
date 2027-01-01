export type PhoneType = "MAIN" | "WORK" | "MOBILE" | "HOME" | "OTHER";

export const PHONE_TYPES: { value: PhoneType; label: string }[] = [
  { value: "MAIN", label: "Main" },
  { value: "WORK", label: "Work" },
  { value: "MOBILE", label: "Mobile" },
  { value: "HOME", label: "Home" },
  { value: "OTHER", label: "Other" },
];

export function phoneTypeLabel(value: string | null | undefined) {
  return PHONE_TYPES.find((item) => item.value === value)?.label ?? "Mobile";
}

export function splitPersonName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0]!, lastName: "" };
  return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") };
}

export function personName(firstName: string, lastName: string) {
  return [firstName.trim(), lastName.trim()].filter(Boolean).join(" ");
}

export function clientDisplayName(client: {
  firstName?: string | null;
  lastName?: string | null;
  companyName?: string | null;
  useCompanyNameAsPrimary?: boolean | null;
  name?: string | null;
}) {
  const company = client.companyName?.trim() || "";
  if (client.useCompanyNameAsPrimary && company) return company;
  const person = personName(client.firstName ?? "", client.lastName ?? "");
  if (person) return person;
  if (company) return company;
  return client.name?.trim() || "Client";
}

export function normalizePhoneType(value: string | null | undefined): PhoneType {
  return value === "MAIN" || value === "WORK" || value === "HOME" || value === "OTHER" ? value : "MOBILE";
}

export type CommDefaults = {
  quoteFollowUpEnabled: boolean;
  invoiceFollowUpEnabled: boolean;
  visitReminderEnabled: boolean;
  jobClosureFollowUpEnabled: boolean;
  quoteFollowUpDays: number[];
  invoiceFollowUpDays: number[];
};

export function companyCommDefaults(company: {
  quoteFollowUpEnabled?: boolean | null;
  invoiceFollowUpEnabled?: boolean | null;
  visitReminderEnabled?: boolean | null;
  jobClosureFollowUpEnabled?: boolean | null;
  quoteFollowUpDays?: number[] | null;
  invoiceFollowUpDays?: number[] | null;
}): CommDefaults {
  return {
    quoteFollowUpEnabled: Boolean(company.quoteFollowUpEnabled),
    invoiceFollowUpEnabled: Boolean(company.invoiceFollowUpEnabled),
    visitReminderEnabled: company.visitReminderEnabled !== false,
    jobClosureFollowUpEnabled: Boolean(company.jobClosureFollowUpEnabled),
    quoteFollowUpDays: company.quoteFollowUpDays?.length ? company.quoteFollowUpDays : [3, 7, 14],
    invoiceFollowUpDays: company.invoiceFollowUpDays?.length ? company.invoiceFollowUpDays : [3, 7, 14],
  };
}

export function clientCommSettings(
  company: Parameters<typeof companyCommDefaults>[0],
  client: {
    quoteFollowUpEnabled?: boolean | null;
    invoiceFollowUpEnabled?: boolean | null;
    visitReminderEnabled?: boolean | null;
    jobClosureFollowUpEnabled?: boolean | null;
    quoteFollowUpDays?: number[] | null;
    invoiceFollowUpDays?: number[] | null;
  },
): CommDefaults {
  const defaults = companyCommDefaults(company);
  return {
    quoteFollowUpEnabled: client.quoteFollowUpEnabled ?? defaults.quoteFollowUpEnabled,
    invoiceFollowUpEnabled: client.invoiceFollowUpEnabled ?? defaults.invoiceFollowUpEnabled,
    visitReminderEnabled: client.visitReminderEnabled ?? defaults.visitReminderEnabled,
    jobClosureFollowUpEnabled: client.jobClosureFollowUpEnabled ?? defaults.jobClosureFollowUpEnabled,
    quoteFollowUpDays: client.quoteFollowUpDays?.length ? client.quoteFollowUpDays : defaults.quoteFollowUpDays,
    invoiceFollowUpDays: client.invoiceFollowUpDays?.length ? client.invoiceFollowUpDays : defaults.invoiceFollowUpDays,
  };
}

export function parseDayList(value: unknown, fallback: number[]) {
  const raw = Array.isArray(value)
    ? value
    : String(value ?? "")
        .split(/[,\s]+/)
        .filter(Boolean);
  const days = raw.map(Number).filter((day) => Number.isInteger(day) && day > 0 && day <= 90);
  return days.length ? [...new Set(days)].sort((a, b) => a - b) : fallback;
}
