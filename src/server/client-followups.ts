import { prisma } from "@/lib/db";
import { clientCommSettings } from "@/lib/client-identity";
import { deliverEmail, portalDocumentEmail, smtpConfigured } from "@/lib/mail";
import { companyLogoSrc } from "@/lib/storage";
import { emailBaseUrl } from "@/server/url";
import { ensureClientPortalToken, snapshotRecipient } from "@/server/clients";

function daysBetween(from: Date, to: Date) {
  return Math.floor((to.getTime() - from.getTime()) / 86_400_000);
}

async function sendClientEmail(input: {
  companyId: string;
  clientId: string;
  kind: string;
  documentId: string;
  dayOffset: number;
  subject: string;
  message: string;
  link: string;
  buttonLabel: string;
}) {
  const company = await prisma.company.findUnique({ where: { id: input.companyId } });
  const client = await ensureClientPortalToken(input.clientId, input.companyId);
  if (!company || !client?.email) return { status: "SKIPPED" as const };
  const already = await prisma.clientFollowUpSend.findUnique({
    where: {
      kind_documentId_dayOffset_toEmail: {
        kind: input.kind,
        documentId: input.documentId,
        dayOffset: input.dayOffset,
        toEmail: client.email,
      },
    },
  });
  if (already) return { status: "SKIPPED" as const };
  const baseUrl = emailBaseUrl();
  const logo = companyLogoSrc(company);
  const content = portalDocumentEmail({
    message: input.message,
    link: input.link,
    buttonLabel: input.buttonLabel,
    company: company.name,
    logoUrl: logo ? `${baseUrl}${logo}` : null,
  });
  const delivered = await deliverEmail({
    to: client.email,
    subject: input.subject,
    fromName: company.name,
    replyTo: company.email || undefined,
    ...content,
  });
  const recipient = await snapshotRecipient(input.companyId, input.clientId, client.email);
  await prisma.clientFollowUpSend.create({
    data: {
      companyId: input.companyId,
      clientId: input.clientId,
      kind: input.kind,
      documentId: input.documentId,
      dayOffset: input.dayOffset,
      toEmail: recipient.toEmail,
      toName: recipient.toName,
    },
  });
  await prisma.message.create({
    data: {
      companyId: input.companyId,
      kind: input.kind,
      documentId: input.documentId,
      toEmail: recipient.toEmail,
      toName: recipient.toName,
      subject: input.subject,
      status: delivered.status,
      error: delivered.error,
    },
  });
  return delivered;
}

export async function sendJobClosureFollowUp(jobId: string) {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { client: true, company: true },
  });
  if (!job || job.status !== "COMPLETED") return;
  const settings = clientCommSettings(job.company, job.client);
  if (!settings.jobClosureFollowUpEnabled) return;
  const client = await ensureClientPortalToken(job.clientId, job.companyId);
  const baseUrl = emailBaseUrl();
  await sendClientEmail({
    companyId: job.companyId,
    clientId: job.clientId,
    kind: "JOB_CLOSURE",
    documentId: job.id,
    dayOffset: 0,
    subject: `${job.company.name}: thank you`,
    message: `Thank you for choosing ${job.company.name}. ${job.title} is complete. We would appreciate any feedback.`,
    link: `${baseUrl}/portal/${client?.portalToken}`,
    buttonLabel: "Open client portal",
  });
}

export async function processClientFollowUps(now = new Date()) {
  const emails: { status: string; error: string | null }[] = [];
  const estimates = await prisma.estimate.findMany({
    where: { status: { in: ["SENT", "VIEWED"] }, sentAt: { not: null } },
    include: { client: true, company: true },
    take: 200,
  });
  for (const estimate of estimates) {
    const settings = clientCommSettings(estimate.company, estimate.client);
    if (!settings.quoteFollowUpEnabled || !estimate.sentAt) continue;
    const age = daysBetween(estimate.sentAt, now);
    if (!settings.quoteFollowUpDays.includes(age)) continue;
    const client = await ensureClientPortalToken(estimate.clientId, estimate.companyId);
    const baseUrl = emailBaseUrl();
    const delivered = await sendClientEmail({
      companyId: estimate.companyId,
      clientId: estimate.clientId,
      kind: "QUOTE_FOLLOW_UP",
      documentId: estimate.id,
      dayOffset: age,
      subject: `${estimate.company.name}: quote ${estimate.number} follow-up`,
      message: `This is a reminder that quote ${estimate.number} is still waiting for your review.`,
      link: `${baseUrl}/portal/${client?.portalToken}/quotes/${estimate.id}`,
      buttonLabel: "View quote online",
    });
    if (delivered.status !== "SKIPPED") emails.push({ status: delivered.status, error: "error" in delivered ? delivered.error : null });
  }

  const invoices = await prisma.invoice.findMany({
    where: { status: { in: ["SENT", "VIEWED", "PARTIAL"] }, balanceCents: { gt: 0 } },
    include: { client: true, company: true },
    take: 200,
  });
  for (const invoice of invoices) {
    const settings = clientCommSettings(invoice.company, invoice.client);
    if (!settings.invoiceFollowUpEnabled) continue;
    const age = daysBetween(invoice.dueDate, now);
    if (age < 1 || !settings.invoiceFollowUpDays.includes(age)) continue;
    const client = await ensureClientPortalToken(invoice.clientId, invoice.companyId);
    const baseUrl = emailBaseUrl();
    const delivered = await sendClientEmail({
      companyId: invoice.companyId,
      clientId: invoice.clientId,
      kind: "INVOICE_FOLLOW_UP",
      documentId: invoice.id,
      dayOffset: age,
      subject: `${invoice.company.name}: invoice ${invoice.number} is overdue`,
      message: `Invoice ${invoice.number} is past due. You can review it and pay from the client portal.`,
      link: `${baseUrl}/portal/${client?.portalToken}/invoices/${invoice.id}`,
      buttonLabel: "View invoice online",
    });
    if (delivered.status !== "SKIPPED") emails.push({ status: delivered.status, error: "error" in delivered ? delivered.error : null });
  }
  return { emails, smtpConfigured: smtpConfigured() };
}
