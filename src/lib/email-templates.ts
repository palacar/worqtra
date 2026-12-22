import { formatWhen } from "@/lib/dates";
import { money } from "@/lib/format";

export const EMAIL_MERGE_VARIABLES = [
  "{{client_name}}",
  "{{company_name}}",
  "{{company_email}}",
  "{{total}}",
  "{{date}}",
  "{{number}}",
  "{{due_date}}",
] as const;

export const DEFAULT_QUOTE_EMAIL_SUBJECT = "Quote #{{number}} from {{company_name}} - {{date}}";
export const DEFAULT_QUOTE_EMAIL_BODY = [
  "Hi {{client_name}},",
  "",
  "Please review quote #{{number}} from {{company_name}} for {{total}}, dated {{date}}.",
  "",
  "Thank you,",
  "{{company_name}}",
  "{{company_email}}",
].join("\n");

export const DEFAULT_INVOICE_EMAIL_SUBJECT = "Invoice #{{number}} from {{company_name}} - {{date}}";
export const DEFAULT_INVOICE_EMAIL_BODY = [
  "Hi {{client_name}},",
  "",
  "Please review invoice #{{number}} from {{company_name}} for {{total}}. It is due {{due_date}}.",
  "",
  "Thank you,",
  "{{company_name}}",
  "{{company_email}}",
].join("\n");

export type EmailTemplateValues = {
  client_name: string;
  company_name: string;
  company_email: string;
  total: string;
  date: string;
  number: string;
  due_date: string;
};

export type CompanyEmailTemplates = {
  name: string;
  email: string;
  quoteEmailSubject: string | null;
  quoteEmailBody: string | null;
  invoiceEmailSubject: string | null;
  invoiceEmailBody: string | null;
};

export function savedOrDefault(saved: string | null | undefined, fallback: string) {
  return saved?.trim() ? saved : fallback;
}

export function renderEmailTemplate(template: string, values: EmailTemplateValues) {
  return template.replace(
    /\{\{\s*(client_name|company_name|company_email|total|date|number|due_date)\s*\}\}/g,
    (_, key: keyof EmailTemplateValues) => values[key] ?? "",
  );
}

export function effectiveEmailTemplates(company: CompanyEmailTemplates) {
  return {
    quoteEmailSubject: savedOrDefault(company.quoteEmailSubject, DEFAULT_QUOTE_EMAIL_SUBJECT),
    quoteEmailBody: savedOrDefault(company.quoteEmailBody, DEFAULT_QUOTE_EMAIL_BODY),
    invoiceEmailSubject: savedOrDefault(company.invoiceEmailSubject, DEFAULT_INVOICE_EMAIL_SUBJECT),
    invoiceEmailBody: savedOrDefault(company.invoiceEmailBody, DEFAULT_INVOICE_EMAIL_BODY),
  };
}

export function quoteEmailDraft(
  company: CompanyEmailTemplates,
  quote: { clientName: string; number: string; totalCents: number; issueDate: Date },
) {
  const values: EmailTemplateValues = {
    client_name: quote.clientName,
    company_name: company.name,
    company_email: company.email,
    total: money(quote.totalCents),
    date: formatWhen(quote.issueDate),
    number: quote.number,
    due_date: "",
  };
  const templates = effectiveEmailTemplates(company);
  return {
    defaultSubject: renderEmailTemplate(templates.quoteEmailSubject, values),
    defaultMessage: renderEmailTemplate(templates.quoteEmailBody, values),
  };
}

export function invoiceEmailDraft(
  company: CompanyEmailTemplates,
  invoice: { clientName: string; number: string; totalCents: number; issueDate: Date; dueDate: Date },
) {
  const values: EmailTemplateValues = {
    client_name: invoice.clientName,
    company_name: company.name,
    company_email: company.email,
    total: money(invoice.totalCents),
    date: formatWhen(invoice.issueDate),
    number: invoice.number,
    due_date: formatWhen(invoice.dueDate),
  };
  const templates = effectiveEmailTemplates(company);
  return {
    defaultSubject: renderEmailTemplate(templates.invoiceEmailSubject, values),
    defaultMessage: renderEmailTemplate(templates.invoiceEmailBody, values),
  };
}
