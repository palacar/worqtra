import { AuthError, type Viewer } from "@/lib/guards";
import { parseEmailList, portalDocumentEmail, deliverEmail } from "@/lib/mail";
import { prisma } from "@/lib/db";
import { ensureClientPortalToken } from "@/server/clients";
import { sendEstimate } from "@/server/estimates";
import { paymentMethodLines } from "@/lib/payment-methods";
import { sendInvoice } from "@/server/invoices";
import { estimatePdfForViewer, invoicePdfForViewer } from "@/server/pdf-docs";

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
  const portalLink = `${input.baseUrl}/portal/${client?.portalToken}/quotes/${estimate.id}`;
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
    buttonLabel: "View quote in Client Portal",
    company: estimate.company.name,
  });
  const cc = input.sendCopy ? viewer.email : undefined;
  let delivery: "STUBBED" | "SENT" | "FAILED" = "SENT";
  let error: string | null = null;
  for (const to of recipients) {
    const delivered = await deliverEmail({ to, cc, subject, fromName: estimate.company.name, ...content, attachments });
    delivery = delivered.status;
    error = delivered.error;
    await prisma.message.create({
      data: {
        companyId: estimate.companyId,
        kind: "ESTIMATE",
        documentId: estimate.id,
        toEmail: to,
        subject,
        status: delivered.status,
        error: delivered.error,
      },
    });
  }
  await sendEstimate(viewer, estimate.id, {
    to: recipients[0]!,
    note: message,
    baseUrl: input.baseUrl,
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
  const portalLink = `${input.baseUrl}/portal/${client?.portalToken}/invoices/${invoice.id}`;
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
    buttonLabel: invoice.allowCardPayments && invoice.company.stripeConnectChargesEnabled ? "Pay invoice in Client Portal" : "View invoice in Client Portal",
    company: invoice.company.name,
    paymentLines: paymentMethodLines(invoice.company, portalLink, invoice.allowCardPayments),
  });
  const cc = input.sendCopy ? viewer.email : undefined;
  let delivery: "STUBBED" | "SENT" | "FAILED" = "SENT";
  let error: string | null = null;
  for (const to of recipients) {
    const delivered = await deliverEmail({ to, cc, subject, fromName: invoice.company.name, ...content, attachments });
    delivery = delivered.status;
    error = delivered.error;
    await prisma.message.create({
      data: {
        companyId: invoice.companyId,
        kind: "INVOICE",
        documentId: invoice.id,
        toEmail: to,
        subject,
        status: delivered.status,
        error: delivered.error,
      },
    });
  }
  await sendInvoice(viewer, invoice.id, {
    to: recipients[0]!,
    note: message,
    baseUrl: input.baseUrl,
    skipDelivery: true,
  });
  return { link: portalLink, delivery, error, recipients };
}
