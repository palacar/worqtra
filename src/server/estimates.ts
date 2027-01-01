import type { EstimateStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { computeTotals, estimateDisplayStatus } from "@/lib/billing-math";
import { addDateKey, dateKeyToNoonUtc, todayKey } from "@/lib/dates";
import { estimateInputSchema } from "@/lib/documents";
import { money } from "@/lib/format";
import { AuthError, assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { portalDocumentEmail, deliverEmail } from "@/lib/mail";
import { companyLogoSrc } from "@/lib/storage";
import { emailBaseUrl } from "@/server/url";
import { ensureClientPortalToken, snapshotRecipient } from "@/server/clients";
import { publicToken } from "@/lib/token";
import { assertUniqueNumber, bumpNumberCounter, lineData, nextNumber } from "@/server/numbers";
import { saveDocumentFields } from "@/server/document-fields";
import { companyDisclaimer } from "@/lib/document-sections";
import { syncEstimateLines } from "@/server/document-lines";
import { notifyQuoteDecision, recordClientQuoteView } from "@/server/notifications";
import { decimalToNumber, requireActiveCompany, requireClient, resolvePropertyId } from "@/server/scope";

const estimateInclude = {
  lines: { orderBy: { sortOrder: "asc" as const } },
  client: true,
  property: true,
  request: true,
  job: true,
  invoices: true,
  company: true,
  createdBy: true,
  quoteMessages: { orderBy: { createdAt: "asc" as const } },
};

function totalsFor(data: {
  lines: { description: string; quantity: number; unitPriceCents: number; taxable: boolean }[];
  taxPercent: number;
  discountType: "NONE" | "PERCENT" | "FIXED";
  discountPercent?: number;
  discountCents?: number;
}) {
  return computeTotals({
    lines: data.lines,
    taxPercent: data.taxPercent,
    discountType: data.discountType,
    discountPercent: data.discountPercent,
    discountCents: data.discountCents,
  });
}

export async function listEstimates(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "estimates.view");
  return prisma.estimate.findMany({
    where: { companyId },
    include: {
      client: true,
      company: true,
      quoteMessages: {
        where: { authorRole: "CLIENT", officeReadAt: null },
        select: { id: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getEstimate(viewer: Viewer, id: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "estimates.view");
  return prisma.estimate.findFirst({ where: { id, companyId }, include: estimateInclude });
}

export async function listMessages(companyId: string, documentId: string) {
  return prisma.message.findMany({
    where: { companyId, documentId },
    orderBy: { createdAt: "desc" },
  });
}

export async function saveEstimate(viewer: Viewer, input: unknown, id?: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "estimates.write");
  await requireActiveCompany(companyId, viewer);
  const data = estimateInputSchema.parse(input);
  await requireClient(companyId, data.clientId);
  const propertyId = await resolvePropertyId(companyId, data.clientId, data.propertyId);
  if (data.requestId) {
    const request = await prisma.request.findFirst({
      where: { id: data.requestId, companyId, clientId: data.clientId },
    });
    if (!request) throw new AuthError("That request is not in your company.");
  }
  const totals = totalsFor(data);
  const shared = {
    clientId: data.clientId,
    propertyId,
    requestId: data.requestId,
    title: data.title,
    issueDate: dateKeyToNoonUtc(data.issueDate),
    expiryDate: data.expiryDate ? dateKeyToNoonUtc(data.expiryDate) : null,
    taxPercent: data.taxPercent,
    discountType: data.discountType,
    discountPercent: data.discountType === "PERCENT" ? data.discountPercent ?? 0 : 0,
    discountCents: data.discountType === "FIXED" ? data.discountCents ?? 0 : 0,
    descriptionOfWork: data.descriptionOfWork?.trim() ? data.descriptionOfWork.trim() : null,
    notes: data.notes ?? "",
    terms: data.terms ?? "",
    internalNote: data.internalNote ?? "",
    salespersonId: data.salespersonId,
    clientMessage: data.clientMessage ?? "",
    clientWorkOrder: data.clientWorkOrder ?? "",
    hideQty: data.hideQty,
    hideUnitPrice: data.hideUnitPrice,
    hideLineTotal: data.hideLineTotal,
    hideTotals: data.hideTotals,
    depositType: data.depositType,
    depositCents: data.depositCents,
    depositPercent: data.depositPercent,
    subtotalCents: totals.subtotalCents,
    taxCents: totals.taxCents,
    totalCents: totals.totalCents,
  };
  if (data.applyDisclaimer) {
    await prisma.company.update({ where: { id: companyId }, data: { estimateDisclaimer: data.terms ?? "", estimateTerms: data.terms ?? "" } });
  }
  if (data.number) await assertUniqueNumber(companyId, "estimate", data.number, id);
  if (id) {
    const existing = await prisma.estimate.findFirst({ where: { id, companyId } });
    if (!existing) return null;
    if (existing.status === "DECLINED") {
      throw new AuthError("Declined estimates stay locked. Duplicate it into a new draft instead.");
    }
    await prisma.$transaction(async (tx) => {
      await tx.estimate.update({
        where: { id },
        data: { ...shared, ...(data.number ? { number: data.number } : {}) },
      });
      await syncEstimateLines(tx, id, data.lines);
    });
    if (data.requestId) {
      await prisma.request.updateMany({
        where: { id: data.requestId, companyId, status: { in: ["NEW", "ASSESSED", "QUOTED"] } },
        data: { status: "CONVERTED" },
      });
    }
    if (data.number) await bumpNumberCounter(companyId, "estimate", data.number);
    await saveDocumentFields(companyId, "ESTIMATE", id, data.customFields);
    return prisma.estimate.findFirst({ where: { id, companyId } });
  }
  const created = await prisma.estimate.create({
    data: {
      ...shared,
      companyId,
      number: data.number ? await assertUniqueNumber(companyId, "estimate", data.number) : await nextNumber(companyId, "estimate"),
      publicToken: publicToken(),
      createdById: viewer.userId,
      lines: { create: lineData(data.lines) },
    },
  });
  if (data.requestId) {
    await prisma.request.updateMany({
      where: { id: data.requestId, companyId, status: { in: ["NEW", "ASSESSED", "QUOTED"] } },
      data: { status: "CONVERTED" },
    });
  }
  if (data.number) await bumpNumberCounter(companyId, "estimate", data.number);
  await saveDocumentFields(companyId, "ESTIMATE", created.id, data.customFields);
  return created;
}

export async function ensureEstimateForRequest(viewer: Viewer, requestId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "estimates.write");
  const request = await prisma.request.findFirst({ where: { id: requestId, companyId } });
  if (!request) throw new AuthError("That request is not in your company.");
  const existing = await prisma.estimate.findFirst({
    where: { companyId, requestId, status: { not: "DECLINED" } },
    orderBy: { createdAt: "desc" },
  });
  if (existing) {
    await prisma.request.updateMany({
      where: { id: request.id, companyId, status: { notIn: ["LOST", "CLOSED"] } },
      data: { status: "CONVERTED" },
    });
    return existing;
  }
  const company = await requireActiveCompany(companyId, viewer);
  const created = await saveEstimate(viewer, {
    clientId: request.clientId,
    propertyId: request.propertyId,
    requestId: request.id,
    title: "",
    issueDate: todayKey(),
    expiryDate: addDateKey(todayKey(), 30),
    taxPercent: Number(company.defaultTaxPercent),
    discountType: "NONE",
    discountPercent: 0,
    discountCents: 0,
    descriptionOfWork: "",
    notes: "",
    terms: companyDisclaimer("estimate", company),
    internalNote: "",
    lines: [{ description: "", quantity: 1, unitPriceCents: 0, taxable: true }],
  });
  if (!created) throw new AuthError("The estimate could not be created.");
  return created;
}

export async function sendEstimate(
  viewer: Viewer,
  id: string,
  input: { to: string; note?: string; baseUrl: string; skipDelivery?: boolean },
) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "estimates.write");
  await requireActiveCompany(companyId, viewer);
  const estimate = await prisma.estimate.findFirst({
    where: { id, companyId },
    include: { company: true, client: true },
  });
  if (!estimate) throw new AuthError("That estimate is not in your company.");
  const to = input.to.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new AuthError("Enter an email address.");
  const client = await ensureClientPortalToken(estimate.clientId, companyId);
  const baseUrl = emailBaseUrl(input.baseUrl);
  const link = `${baseUrl}/portal/${client?.portalToken}/quotes/${estimate.id}`;
  const logo = companyLogoSrc(estimate.company);
  let delivered: { status: "STUBBED" | "SENT" | "FAILED"; error: string | null } = { status: "STUBBED", error: null };
  if (!input.skipDelivery) {
    const content = portalDocumentEmail({
      message: input.note?.trim() || `${estimate.company.name} sent you quote ${estimate.number} for ${money(estimate.totalCents)}.`,
      link,
      buttonLabel: "View quote online",
      company: estimate.company.name,
      logoUrl: logo ? `${baseUrl}${logo}` : null,
    });
    const subject = `Estimate ${estimate.number} from ${estimate.company.name}`;
    delivered = await deliverEmail({ to, subject, fromName: estimate.company.name, ...content });
    const recipient = await snapshotRecipient(companyId, estimate.clientId, to);
    await prisma.message.create({
      data: {
        companyId,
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
  const nextStatus: EstimateStatus =
    estimate.status === "DRAFT" || estimate.status === "SENT" || estimate.status === "VIEWED" || estimate.status === "CHANGES_REQUESTED"
      ? "SENT"
      : estimate.status;
  await prisma.estimate.update({
    where: { id: estimate.id },
    data: { status: nextStatus, sentAt: new Date() },
  });
  return { link, delivery: delivered.status, error: delivered.error };
}

async function setDecision(
  estimateId: string,
  status: "APPROVED" | "DECLINED",
  name: string,
  note: string,
) {
  await prisma.estimate.update({
    where: { id: estimateId },
    data: {
      status,
      decisionName: name.trim() || null,
      decisionNote: note.trim() || null,
      approvedAt: status === "APPROVED" ? new Date() : null,
      declinedAt: status === "DECLINED" ? new Date() : null,
      signedByName: status === "APPROVED" ? name.trim() || null : null,
      signedAt: status === "APPROVED" ? new Date() : null,
    },
  });
}

export async function decideEstimate(
  viewer: Viewer,
  id: string,
  decision: "APPROVED" | "DECLINED",
  note = "",
) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "estimates.write");
  await requireActiveCompany(companyId, viewer);
  const estimate = await prisma.estimate.findFirst({ where: { id, companyId } });
  if (!estimate) throw new AuthError("That estimate is not in your company.");
  if (estimate.status === "CONVERTED" || estimate.status === "DECLINED") {
    throw new AuthError("This estimate can no longer be changed.");
  }
  const display = estimateDisplayStatus(estimate);
  if (display === "EXPIRED") throw new AuthError("This estimate has expired. Extend the date before approving it.");
  await setDecision(estimate.id, decision, viewer.name, note);
}

export async function getPublicEstimate(token: string) {
  const estimate = await prisma.estimate.findUnique({
    where: { publicToken: token },
    include: { lines: { orderBy: { sortOrder: "asc" } }, client: true, property: true, company: true },
  });
  if (!estimate || estimate.status === "DRAFT") return null;
  return estimate;
}

export async function markEstimateViewed(token: string) {
  const estimate = await getPublicEstimate(token);
  if (!estimate) return null;
  if (estimate.status === "SENT") {
    await prisma.estimate.update({
      where: { id: estimate.id },
      data: { status: "VIEWED", viewedAt: new Date() },
    });
    await recordClientQuoteView(estimate.id);
    return getPublicEstimate(token);
  }
  await recordClientQuoteView(estimate.id);
  return estimate;
}

export async function decideEstimateByToken(
  token: string,
  decision: "APPROVED" | "DECLINED",
  name: string,
  note: string,
) {
  const estimate = await getPublicEstimate(token);
  if (!estimate) throw new AuthError("This estimate link is not active.");
  if (estimate.status === "APPROVED" || estimate.status === "CONVERTED") {
    return { already: true as const, status: estimate.status };
  }
  if (estimate.status === "DECLINED") return { already: true as const, status: estimate.status };
  if (estimateDisplayStatus(estimate) === "EXPIRED") {
    throw new AuthError("This estimate has expired. Ask the company to send an updated one.");
  }
  if (!name.trim()) throw new AuthError("Add your name so the company knows who decided.");
  await setDecision(estimate.id, decision, name, note);
  await notifyQuoteDecision(estimate.id, decision === "APPROVED" ? "quoteApproved" : "quoteDeclined");
  return { already: false as const, status: decision };
}

export function estimateLinesToInput(lines: { description: string; details?: string | null; quantity: unknown; unitPriceCents: number; taxable: boolean }[]) {
  return lines.map((line) => ({
    description: line.description,
    details: line.details ?? null,
    quantity: decimalToNumber(line.quantity as number),
    unitPriceCents: line.unitPriceCents,
    taxable: line.taxable,
  }));
}
