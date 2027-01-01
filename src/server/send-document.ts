import { AuthError, type Viewer } from "@/lib/guards";
import { parseEmailList, portalDocumentEmail, deliverEmail } from "@/lib/mail";
import { prisma } from "@/lib/db";
import { ensureClientPortalToken, snapshotRecipient } from "@/server/clients";
import { sendEstimate } from "@/server/estimates";
import { paymentMethodLines } from "@/lib/payment-methods";
import { sendInvoice } from "@/server/invoices";
import { estimatePdfForViewer, invoicePdfForViewer } from "@/server/pdf-docs";
import { companyLogoSrc } from "@/lib/storage";
import { emailBaseUrl } from "@/server/url";

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export type SendDocumentInput = {
  to: string;
  subject: string;
  message: string;
  sendCopy: boolean;
  attachPdf: boolean;
  files: { filename: string; content: Buffer; contentType: string }[];
  baseUrl: string;
};

function safeFilename(name: string) {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 80);
  return cleaned || "attachment";
}

export async function sendQuoteEmail(viewer: Viewer, id: string, input: SendDocumentInput) {
  let recipients: string[];
  try {
    recipients = parseEmailList(input.to);
  } catch (error) {
    throw new AuthError(error instanceof Error ? error.message : "Enter a valid email address.");
  }
  const subject = input.subject.trim();
  const message = input.message.trim();
  if (!subject) throw new AuthError("Add a subject.");
  if (!message) throw new AuthError("Add a message.");
  const estimate = await prisma.estimate.findFirst({
    where: { id, companyId: viewer.companyId ?? "" },
    include: { client: true, company: true },
  });
  if (!estimate) throw new AuthError("That quote is not in your company.");
  const client = await ensureClientPortalToken(estimate.clientId, estimate.companyId);
  const baseUrl = emailBaseUrl(input.baseUrl);
  const portalLink = `${baseUrl}/portal/${client?.portalToken}/quotes/${estimate.id}`;
  const logo = companyLogoSrc(estimate.company);
  const attachments = [...input.files.map((file) => ({ ...file, filename: safeFilename(file.filename) }))];
  if (input.attachPdf) {
    const pdf = await estimatePdfForViewer(viewer, estimate.id);
    if (!pdf) throw new AuthError("The quote PDF could not be created.");
    attachments.unshift({ filename: `quote_${estimate.number}.pdf`, content: pdf, contentType: "application/pdf" });
  }
  const totalBytes = attachments.reduce((sum, file) => sum + file.content.length, 0);
  if (totalBytes > MAX_ATTACHMENT_BYTES) throw new AuthError("Attachments must be 10 MB or less in total.");
  const content = portalDocumentEmail({
    message,
    link: portalLink,
    buttonLabel: "View quote online",
    company: estimate.company.name,
    logoUrl: logo ? `${baseUrl}${logo}` : null,
  });
  const cc = input.sendCopy ? viewer.email : undefined;
  let delivery: "STUBBED" | "SENT" | "FAILED" = "SENT";
  let error: string | null = null;
  for (const to of recipients) {
    const delivered = await deliverEmail({ to, cc, subject, fromName: estimate.company.name, ...content, attachments });
    delivery = delivered.status;
    error = delivered.error;
    const recipient = await snapshotRecipient(estimate.companyId, estimate.clientId, to);
    await prisma.message.create({
      data: {
        companyId: estimate.companyId,
        kind: "ESTIMATE",
        documentId: estimate.id,
        toEmail: recipient.toEmail,
        toName: recipient.toName,
        subject,
        status: delivered.status,
        error: delivered.error,
      },
    });
  }
  await sendEstimate(viewer, estimate.id, {
    to: recipients[0]!,
    note: message,
    baseUrl,
    skipDelivery: true,
  });
  return { link: portalLink, delivery, error, recipients };
}

export async function sendInvoiceEmail(viewer: Viewer, id: string, input: SendDocumentInput) {
  let recipients: string[];
  try {
    recipients = parseEmailList(input.to);
  } catch (error) {
    throw new AuthError(error instanceof Error ? error.message : "Enter a valid email address.");
  }
  const subject = input.subject.trim();
  const message = input.message.trim();
  if (!subject) throw new AuthError("Add a subject.");
  if (!message) throw new AuthError("Add a message.");
  const invoice = await prisma.invoice.findFirst({
    where: { id, companyId: viewer.companyId ?? "" },
    include: { client: true, company: true },
  });
  if (!invoice) throw new AuthError("That invoice is not in your company.");
  if (invoice.status === "VOID") throw new AuthError("Void invoices cannot be sent.");
  const client = await ensureClientPortalToken(invoice.clientId, invoice.companyId);
  const baseUrl = emailBaseUrl(input.baseUrl);
  const portalLink = `${baseUrl}/portal/${client?.portalToken}/invoices/${invoice.id}`;
  const logo = companyLogoSrc(invoice.company);
  const cardPay = Boolean(invoice.allowCardPayments && invoice.company.stripeConnectChargesEnabled);
  const attachments = [...input.files.map((file) => ({ ...file, filename: safeFilename(file.filename) }))];
  if (input.attachPdf) {
    const pdf = await invoicePdfForViewer(viewer, invoice.id);
    if (!pdf) throw new AuthError("The invoice PDF could not be created.");
    attachments.unshift({ filename: `invoice_${invoice.number}.pdf`, content: pdf, contentType: "application/pdf" });
  }
  const totalBytes = attachments.reduce((sum, file) => sum + file.content.length, 0);
  if (totalBytes > MAX_ATTACHMENT_BYTES) throw new AuthError("Attachments must be 10 MB or less in total.");
  const content = portalDocumentEmail({
    message,
    link: portalLink,
    buttonLabel: "View invoice online",
    company: invoice.company.name,
    paymentLines: paymentMethodLines(invoice.company, portalLink, invoice.allowCardPayments),
    logoUrl: logo ? `${baseUrl}${logo}` : null,
    payLink: cardPay ? portalLink : null,
  });
  const cc = input.sendCopy ? viewer.email : undefined;
  let delivery: "STUBBED" | "SENT" | "FAILED" = "SENT";
  let error: string | null = null;
  for (const to of recipients) {
    const delivered = await deliverEmail({ to, cc, subject, fromName: invoice.company.name, ...content, attachments });
    delivery = delivered.status;
    error = delivered.error;
    const recipient = await snapshotRecipient(invoice.companyId, invoice.clientId, to);
    await prisma.message.create({
      data: {
        companyId: invoice.companyId,
        kind: "INVOICE",
        documentId: invoice.id,
        toEmail: recipient.toEmail,
        toName: recipient.toName,
        subject,
        status: delivered.status,
        error: delivered.error,
      },
    });
  }
  await sendInvoice(viewer, invoice.id, {
    to: recipients[0]!,
    note: message,
    baseUrl,
    skipDelivery: true,
  });
  return { link: portalLink, delivery, error, recipients };
}
