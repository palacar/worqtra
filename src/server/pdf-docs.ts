import { estimateDisplayStatus, invoiceDisplayStatus, lineAmountCents } from "@/lib/billing-math";
import { formatWhen } from "@/lib/dates";
import { formatQty, money } from "@/lib/format";
import { renderPdf, type PdfPayload } from "@/lib/pdf";
import { statusLabel } from "@/lib/labels";
import { paymentMethodLines } from "@/lib/payment-methods";
import { clientLines, companyLines, propertyLines, recipientBlock } from "@/lib/present";
import type { Viewer } from "@/lib/guards";
import { getEstimate, getPublicEstimate } from "@/server/estimates";
import { getInvoice, getPublicInvoice } from "@/server/invoices";
import { getJob } from "@/server/jobs";
import { documentCustomFields } from "@/server/document-fields";
import { listDocumentImages, imageBuffers } from "@/server/document-images";

type Line = { description: string; details?: string | null; quantity: unknown; unitPriceCents: number; taxable: boolean };

function linesOf(lines: Line[]) {
  return lines.map((line) => ({
      description: line.description,
      details: line.details ?? null,
      quantity: formatQty(Number(line.quantity)),
      rate: money(line.unitPriceCents),
      amount: money(lineAmountCents({ quantity: Number(line.quantity), unitPriceCents: line.unitPriceCents })),
    }));
}

function basePayload(input: {
  company: Parameters<typeof companyLines>[0] & { name: string; brandColor: string; logoPath: string | null };
  docType: "ESTIMATE" | "INVOICE" | "JOB";
  number: string;
  status: string;
  title: string;
  descriptionOfWork?: string;
  billTo: string[];
  site: string[];
  recipientName: string;
  billingLines: string[];
  meta: { label: string; value: string }[];
  lines: Line[];
  totals: { label: string; value: string; emphasis?: boolean }[];
  notes: string;
  terms: string;
}): PdfPayload {
  return {
    brandColor: input.company.brandColor,
    companyName: input.company.name,
    companyLines: companyLines(input.company),
    company: input.company,
    logoPath: input.company.logoPath,
    docType: input.docType,
    number: input.number,
    status: statusLabel(input.status),
    title: input.title,
    descriptionOfWork: input.descriptionOfWork,
    billTo: input.billTo,
    site: input.site,
    recipientName: input.recipientName,
    billingLines: input.billingLines,
    meta: input.meta,
    lines: linesOf(input.lines),
    totals: input.totals,
    notes: input.notes,
    terms: input.terms,
  };
}

export async function estimatePdfForViewer(viewer: Viewer, id: string) {
  const estimate = await getEstimate(viewer, id);
  if (!estimate) return null;
  return renderPdf(await estimatePayload(estimate as EstimateDoc));
}

export async function estimatePdfForToken(token: string) {
  const estimate = await getPublicEstimate(token);
  if (!estimate) return null;
  return renderPdf(await estimatePayload(estimate));
}

export async function invoicePdfForViewer(viewer: Viewer, id: string) {
  const invoice = await getInvoice(viewer, id);
  if (!invoice) return null;
  return renderPdf(await invoicePayload(invoice));
}

export async function invoicePdfForToken(token: string) {
  const invoice = await getPublicInvoice(token);
  if (!invoice) return null;
  return renderPdf(await invoicePayload(invoice));
}

type EstimateDoc = NonNullable<Awaited<ReturnType<typeof getPublicEstimate>>>;
type InvoiceDoc = NonNullable<Awaited<ReturnType<typeof getPublicInvoice>>>;

async function estimatePayload(estimate: EstimateDoc) {
  const status = estimateDisplayStatus(estimate);
  const payload = basePayload({
    company: estimate.company,
    docType: "ESTIMATE",
    number: estimate.number,
    status,
    title: estimate.title,
    descriptionOfWork: estimate.descriptionOfWork ?? "",
    billTo: clientLines(estimate.client),
    site: propertyLines(estimate.property),
    recipientName: recipientBlock(estimate.client, estimate.property).recipientName,
    billingLines: recipientBlock(estimate.client, estimate.property).billingLines,
    meta: [
      { label: estimate.sentAt ? "Sent on" : "Created", value: formatWhen(estimate.sentAt ?? estimate.issueDate) },
    ],
    lines: estimate.lines,
    totals: [
      { label: "Subtotal", value: money(estimate.subtotalCents) },
      { label: "Discount", value: money(estimate.subtotalCents - (estimate.totalCents - estimate.taxCents)) },
      { label: "Tax", value: money(estimate.taxCents) },
      { label: "Total", value: money(estimate.totalCents), emphasis: true },
    ].filter((row) => row.label !== "Discount" || estimate.subtotalCents - (estimate.totalCents - estimate.taxCents) > 0),
    notes: estimate.notes,
    terms: estimate.terms,
  });
  payload.sentLabel = estimate.sentAt ? "Sent on" : "Created";
  payload.sentValue = formatWhen(estimate.sentAt ?? estimate.createdAt);
  payload.workOrder = estimate.clientWorkOrder.trim();
  payload.serviceLines = propertyLines(estimate.property);
  payload.clientMessage = estimate.clientMessage || estimate.notes;
  payload.customFields = await documentCustomFields(estimate.id);
  payload.hideQty = estimate.hideQty;
  payload.hideUnitPrice = estimate.hideUnitPrice;
  payload.hideLineTotal = estimate.hideLineTotal;
  payload.hideTotals = estimate.hideTotals;
  if (estimate.depositType === "PERCENT" && Number(estimate.depositPercent) > 0) payload.depositLabel = `Deposit ${Number(estimate.depositPercent)}%`;
  if (estimate.depositType === "FIXED" && estimate.depositCents > 0) payload.depositLabel = `Deposit ${money(estimate.depositCents)}`;
  const images = await listDocumentImages(estimate.companyId, "ESTIMATE", estimate.id);
  payload.lines = payload.lines.map((line, index) => ({
    ...line,
    images: imageBuffers(images.filter((image) => image.lineId === estimate.lines[index]?.id).map((image) => image.storageKey)),
  }));
  payload.images = imageBuffers(images.filter((image) => !image.lineId).map((image) => image.storageKey));
  if (estimate.signedAt) {
    payload.signature = {
      name: estimate.signedByName || estimate.decisionName || "Client",
      signedAt: formatWhen(estimate.signedAt, true),
      dataUrl: estimate.signatureData,
    };
  }
  return payload;
}

async function invoicePayload(invoice: InvoiceDoc) {
  const status = invoiceDisplayStatus(invoice);
  const payload = basePayload({
    company: invoice.company,
    docType: "INVOICE",
    number: invoice.number,
    status,
    title: invoice.title,
    billTo: clientLines(invoice.client),
    site: propertyLines(invoice.property),
    ...recipientBlock(invoice.client, invoice.property),
    meta: [
      { label: "Issued", value: formatWhen(invoice.issueDate) },
      { label: "Due", value: formatWhen(invoice.dueDate) },
    ],
    lines: invoice.lines,
    totals: [
      { label: "Subtotal", value: money(invoice.subtotalCents) },
      ...(invoice.discountTotalCents > 0 ? [{ label: "Discount", value: `-${money(invoice.discountTotalCents)}` }] : []),
      { label: "Tax", value: money(invoice.taxCents) },
      { label: "Total", value: money(invoice.totalCents), emphasis: true },
      { label: "Payments applied", value: money(invoice.amountPaidCents) },
      { label: "Balance due", value: money(invoice.balanceCents), emphasis: true },
    ],
    notes: invoice.notes,
    terms: invoice.terms,
  });
  payload.sentValue = formatWhen(invoice.issueDate);
  payload.dueValue = formatWhen(invoice.dueDate);
  payload.workOrder = invoice.clientWorkOrder.trim();
  payload.serviceLines = propertyLines(invoice.property);
  payload.clientMessage = invoice.clientMessage || invoice.notes;
  payload.paid = invoice.status === "PAID" || (invoice.balanceCents <= 0 && invoice.amountPaidCents > 0);
  payload.customFields = await documentCustomFields(invoice.id);
  payload.hideQty = invoice.hideQty;
  payload.hideUnitPrice = invoice.hideUnitPrice;
  payload.hideLineTotal = invoice.hideLineTotal;
  payload.hideTotals = invoice.hideTotals;
  if (invoice.depositType === "PERCENT" && Number(invoice.depositPercent) > 0) payload.depositLabel = `Deposit ${Number(invoice.depositPercent)}%`;
  if (invoice.depositType === "FIXED" && invoice.depositCents > 0) payload.depositLabel = `Deposit ${money(invoice.depositCents)}`;
  const images = await listDocumentImages(invoice.companyId, "INVOICE", invoice.id);
  payload.lines = payload.lines.map((line, index) => ({
    ...line,
    images: imageBuffers(images.filter((image) => image.lineId === invoice.lines[index]?.id).map((image) => image.storageKey)),
  }));
  payload.images = imageBuffers(images.filter((image) => !image.lineId).map((image) => image.storageKey));
  payload.paymentLines = paymentMethodLines(invoice.company, undefined, invoice.allowCardPayments);
  return payload;
}

export async function jobPdfForViewer(viewer: Viewer, id: string) {
  const job = await getJob(viewer, id);
  if (!job || !("lines" in job)) return null;
  const lines = job.lines.length ? job.lines : job.estimate?.lines ?? [];
  const payload = basePayload({
    company: job.company,
    docType: "JOB",
    number: job.number,
    status: statusLabel(job.status),
    title: job.title,
    descriptionOfWork: job.description,
    billTo: clientLines(job.client),
    site: propertyLines(job.property),
    ...recipientBlock(job.client, job.property),
    meta: [],
    lines,
    totals: [],
    notes: job.clientMessage,
    terms: job.terms,
  });
  payload.sentLabel = "Created";
  payload.sentValue = formatWhen(job.createdAt);
  payload.workOrder = job.clientWorkOrder.trim();
  payload.serviceLines = propertyLines(job.property);
  payload.clientMessage = job.clientMessage;
  payload.customFields = await documentCustomFields(job.id);
  payload.hideQty = job.hideQty;
  payload.hideUnitPrice = job.hideUnitPrice;
  payload.hideLineTotal = job.hideLineTotal;
  payload.hideTotals = true;
  if (job.signedAt) {
    payload.signature = {
      name: job.signedByName || "Client",
      signedAt: formatWhen(job.signedAt, true),
      dataUrl: job.signatureData,
    };
  }
  return renderPdf(payload);
}
