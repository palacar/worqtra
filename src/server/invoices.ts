import type { InvoiceStatus, PaymentMethod } from "@prisma/client";
import { prisma } from "@/lib/db";
import { computeTotals, paymentStatus } from "@/lib/billing-math";
import { dateKeyToNoonUtc, todayKey } from "@/lib/dates";
import { invoiceInputSchema } from "@/lib/documents";
import { money } from "@/lib/format";
import { AuthError, assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { deliverEmail, portalDocumentEmail } from "@/lib/mail";
import { companyLogoSrc } from "@/lib/storage";
import { emailBaseUrl } from "@/server/url";
import { ensureClientPortalToken, snapshotRecipient } from "@/server/clients";
import { paymentMethodLines } from "@/lib/payment-methods";
import { publicToken } from "@/lib/token";
import { assertUniqueNumber, bumpNumberCounter, lineData, nextNumber } from "@/server/numbers";
import { saveDocumentFields } from "@/server/document-fields";
import { syncInvoiceLines } from "@/server/document-lines";
import { dueDateForTerms, resolvedPaymentTerms } from "@/lib/payment-terms";
import { decimalToNumber, requireActiveCompany, requireClient, resolvePropertyId } from "@/server/scope";

const invoiceInclude = {
  lines: { orderBy: { sortOrder: "asc" as const } },
  client: true,
  property: true,
  job: true,
  estimate: true,
  payments: { orderBy: { receivedAt: "desc" as const }, include: { recordedBy: true } },
  company: true,
};

export async function listInvoices(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "invoices.view");
  return prisma.invoice.findMany({
    where: { companyId },
    include: { client: true, job: true },
    orderBy: { createdAt: "desc" },
  });
}

export async function getInvoice(viewer: Viewer, id: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "invoices.view");
  return prisma.invoice.findFirst({ where: { id, companyId }, include: invoiceInclude });
}

export async function refreshInvoice(invoiceId: string) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { payments: true },
  });
  if (!invoice || invoice.status === "VOID") return invoice;
  const amountPaidCents = invoice.payments.reduce((sum, payment) => sum + payment.amountCents, 0);
  const balanceCents = Math.max(0, invoice.totalCents - amountPaidCents);
  let status: InvoiceStatus = invoice.status;
  if (amountPaidCents > 0 || invoice.status !== "DRAFT") {
    const next = paymentStatus(invoice.totalCents, amountPaidCents);
    if (next === "PAID") status = "PAID";
    else if (next === "PARTIAL") status = "PARTIAL";
    else if (invoice.status === "VIEWED") status = "VIEWED";
    else if (invoice.status === "DRAFT") status = "DRAFT";
    else status = "SENT";
  }
  return prisma.invoice.update({
    where: { id: invoiceId },
    data: { amountPaidCents, balanceCents, status },
  });
}

export async function saveInvoice(viewer: Viewer, input: unknown, id?: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "invoices.write");
  const company = await requireActiveCompany(companyId, viewer);
  const data = invoiceInputSchema.parse(input);
  const client = await requireClient(companyId, data.clientId);
  const propertyId = await resolvePropertyId(companyId, data.clientId, data.propertyId);
  if (data.jobId) {
    const job = await prisma.job.findFirst({ where: { id: data.jobId, companyId, clientId: data.clientId } });
    if (!job) throw new AuthError("That job is not in your company.");
  }
  if (data.estimateId) {
    const estimate = await prisma.estimate.findFirst({
      where: { id: data.estimateId, companyId, clientId: data.clientId },
    });
    if (!estimate) throw new AuthError("That estimate is not in your company.");
  }
  const totals = computeTotals(data);
  const shared = {
    clientId: data.clientId,
    propertyId,
    jobId: data.jobId,
    estimateId: data.estimateId,
    title: data.title,
    issueDate: dateKeyToNoonUtc(data.issueDate),
    dueDate: dateKeyToNoonUtc(data.dueDate),
    paymentTerms: data.paymentTerms || "NET_30",
    salespersonId: data.salespersonId,
    taxPercent: data.taxPercent,
    discountType: data.discountType,
    discountPercent: data.discountType === "PERCENT" ? data.discountPercent ?? 0 : 0,
    discountCents: data.discountType === "FIXED" ? data.discountCents ?? 0 : 0,
    notes: data.notes ?? "",
    terms: data.terms ?? company.invoiceTerms,
    internalNote: data.internalNote ?? "",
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
    discountTotalCents: totals.discountTotalCents,
    taxCents: totals.taxCents,
    totalCents: totals.totalCents,
  };
  if (data.applyDisclaimer) {
    await prisma.company.update({ where: { id: companyId }, data: { invoiceDisclaimer: data.terms ?? "", invoiceTerms: data.terms ?? "" } });
  }
  if (data.number) await assertUniqueNumber(companyId, "invoice", data.number, id);
  if (id) {
    const existing = await prisma.invoice.findFirst({ where: { id, companyId } });
    if (!existing) return null;
    if (existing.status === "VOID" || existing.status === "PAID" || existing.amountPaidCents > 0) {
      throw new AuthError("Paid, partially paid, and void invoices cannot be edited.");
    }
    await prisma.$transaction(async (tx) => {
      await tx.invoice.update({
        where: { id },
        data: {
          ...shared,
          ...(data.number ? { number: data.number } : {}),
          allowCardPayments: data.allowCardPayments ?? existing.allowCardPayments,
          balanceCents: totals.totalCents - existing.amountPaidCents,
        },
      });
      await syncInvoiceLines(tx, id, data.lines);
    });
    if (data.number) await bumpNumberCounter(companyId, "invoice", data.number);
    await saveDocumentFields(companyId, "INVOICE", id, data.customFields);
    return refreshInvoice(id);
  }
  const created = await prisma.invoice.create({
    data: {
      ...shared,
      companyId,
      number: data.number ? await assertUniqueNumber(companyId, "invoice", data.number) : await nextNumber(companyId, "invoice"),
      publicToken: publicToken(),
      amountPaidCents: 0,
      allowCardPayments: data.allowCardPayments ?? client.allowCardPayments,
      balanceCents: totals.totalCents,
      createdById: viewer.userId,
      lines: { create: lineData(data.lines) },
    },
  });
  if (data.number) await bumpNumberCounter(companyId, "invoice", data.number);
  await saveDocumentFields(companyId, "INVOICE", created.id, data.customFields);
  return created;
}

async function copyFinancials(source: {
  title: string;
  clientId: string;
  propertyId: string | null;
  taxPercent: { toString(): string } | number;
  discountType: "NONE" | "PERCENT" | "FIXED";
  discountPercent: { toString(): string } | number;
  discountCents: number;
  notes: string;
  lines: { description: string; details?: string | null; quantity: unknown; unitPriceCents: number; taxable: boolean }[];
}) {
  return {
    title: source.title,
    clientId: source.clientId,
    propertyId: source.propertyId,
    taxPercent: Number(source.taxPercent),
    discountType: source.discountType,
    discountPercent: Number(source.discountPercent),
    discountCents: source.discountCents,
    notes: source.notes,
    lines: source.lines.map((line) => ({
      description: line.description,
      details: line.details ?? null,
      quantity: decimalToNumber(line.quantity as number),
      unitPriceCents: line.unitPriceCents,
      taxable: line.taxable,
    })),
  };
}

export async function createInvoiceFromEstimate(viewer: Viewer, estimateId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "invoices.write");
  const company = await requireActiveCompany(companyId, viewer);
  const estimate = await prisma.estimate.findFirst({
    where: { id: estimateId, companyId },
    include: { lines: { orderBy: { sortOrder: "asc" } }, job: true },
  });
  if (!estimate) throw new AuthError("That estimate is not in your company.");
  if (estimate.status !== "APPROVED" && estimate.status !== "CONVERTED") {
    throw new AuthError("Approve the estimate before invoicing it.");
  }
  const financials = await copyFinancials(estimate);
  const client = await prisma.client.findFirst({ where: { id: estimate.clientId, companyId } });
  const paymentTerms = resolvedPaymentTerms(client?.paymentTerms, company.defaultPaymentTerms);
  return saveInvoice(viewer, {
    ...financials,
    issueDate: todayKey(),
    dueDate: dueDateForTerms(todayKey(), paymentTerms),
    paymentTerms,
    terms: company.invoiceTerms,
    internalNote: `Created from ${estimate.number}`,
    jobId: estimate.job?.id ?? null,
    estimateId: estimate.id,
  });
}

export async function createInvoiceFromJob(viewer: Viewer, jobId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "invoices.write");
  const company = await requireActiveCompany(companyId, viewer);
  const job = await prisma.job.findFirst({
    where: { id: jobId, companyId },
    include: { estimate: { include: { lines: { orderBy: { sortOrder: "asc" } } } } },
  });
  if (!job) throw new AuthError("That job is not in your company.");
  const client = await prisma.client.findFirst({ where: { id: job.clientId, companyId } });
  const paymentTerms = resolvedPaymentTerms(client?.paymentTerms, company.defaultPaymentTerms);
  if (job.estimate && job.estimate.status !== "DECLINED") {
    const financials = await copyFinancials(job.estimate);
    return saveInvoice(viewer, {
      ...financials,
      issueDate: todayKey(),
      dueDate: dueDateForTerms(todayKey(), paymentTerms),
      paymentTerms,
      terms: company.invoiceTerms,
      internalNote: `Created from ${job.number}`,
      jobId: job.id,
      estimateId: job.estimate.id,
    });
  }
  return saveInvoice(viewer, {
    clientId: job.clientId,
    propertyId: job.propertyId,
    jobId: job.id,
    estimateId: null,
    title: job.title,
    issueDate: todayKey(),
    dueDate: dueDateForTerms(todayKey(), paymentTerms),
    paymentTerms,
    taxPercent: Number(company.defaultTaxPercent),
    discountType: "NONE",
    discountPercent: 0,
    discountCents: 0,
    notes: job.description,
    terms: company.invoiceTerms,
    internalNote: "",
    lines: [{ description: job.title, quantity: 1, unitPriceCents: 0, taxable: true }],
  });
}

export async function sendInvoice(
  viewer: Viewer,
  id: string,
  input: { to: string; note?: string; baseUrl: string; skipDelivery?: boolean },
) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "invoices.write");
  await requireActiveCompany(companyId, viewer);
  const invoice = await getInvoice(viewer, id);
  if (!invoice) throw new AuthError("That invoice is not in your company.");
  if (invoice.status === "VOID") throw new AuthError("Void invoices cannot be sent.");
  const to = input.to.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new AuthError("Enter an email address.");
  const client = invoice.clientId ? await ensureClientPortalToken(invoice.clientId, companyId) : null;
  const baseUrl = emailBaseUrl(input.baseUrl);
  const link = `${baseUrl}/portal/${client?.portalToken}/invoices/${invoice.id}`;
  const logo = companyLogoSrc(invoice.company);
  const cardPay = Boolean(invoice.allowCardPayments && invoice.company.stripeConnectChargesEnabled);
  let delivered: { status: "STUBBED" | "SENT" | "FAILED"; error: string | null } = { status: "STUBBED", error: null };
  if (!input.skipDelivery) {
    const content = portalDocumentEmail({
      message: input.note?.trim() || `${invoice.company.name} sent you invoice ${invoice.number} for ${money(invoice.balanceCents)}.`,
      link,
      buttonLabel: "View invoice online",
      company: invoice.company.name,
      paymentLines: paymentMethodLines(invoice.company, link, invoice.allowCardPayments),
      logoUrl: logo ? `${baseUrl}${logo}` : null,
      payLink: cardPay ? link : null,
    });
    const subject = `Invoice ${invoice.number} from ${invoice.company.name}`;
    delivered = await deliverEmail({ to, subject, fromName: invoice.company.name, ...content });
    const recipient = await snapshotRecipient(companyId, invoice.clientId, to);
    await prisma.message.create({
      data: {
        companyId,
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
  if (invoice.status === "DRAFT") {
    await prisma.invoice.update({ where: { id }, data: { status: "SENT", sentAt: new Date() } });
  } else if (invoice.status === "SENT" || invoice.status === "VIEWED") {
    await prisma.invoice.update({ where: { id }, data: { sentAt: new Date(), status: "SENT" } });
  }
  return { link, delivery: delivered.status, error: delivered.error };
}

export async function recordPayment(
  viewer: Viewer,
  invoiceId: string,
  input: { amountCents: number; method: PaymentMethod; receivedAt: string; reference?: string; note?: string },
) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "invoices.write");
  await requireActiveCompany(companyId, viewer);
  const invoice = await prisma.invoice.findFirst({ where: { id: invoiceId, companyId } });
  if (!invoice || invoice.status === "VOID") throw new AuthError("That invoice cannot take a payment.");
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new AuthError("Enter a payment amount.");
  }
  if (input.amountCents > invoice.balanceCents) {
    throw new AuthError("That amount is more than the balance due.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.receivedAt)) throw new AuthError("Enter the date received.");
  await prisma.payment.create({
    data: {
      companyId,
      invoiceId,
      amountCents: input.amountCents,
      method: input.method,
      reference: input.reference?.trim() || "",
      note: input.note?.trim() || "",
      receivedAt: dateKeyToNoonUtc(input.receivedAt),
      recordedById: viewer.userId,
      source: "MANUAL",
    },
  });
  return refreshInvoice(invoiceId);
}

export async function setInvoiceCardPayments(viewer: Viewer, invoiceId: string, allowCardPayments: boolean) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "invoices.write");
  await requireActiveCompany(companyId, viewer);
  const invoice = await prisma.invoice.findFirst({ where: { id: invoiceId, companyId } });
  if (!invoice) throw new AuthError("That invoice is not in your company.");
  if (invoice.status === "VOID") throw new AuthError("Void invoices cannot change card payment settings.");
  return prisma.invoice.update({ where: { id: invoiceId }, data: { allowCardPayments } });
}

export async function voidInvoice(viewer: Viewer, invoiceId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "invoices.write");
  await requireActiveCompany(companyId, viewer);
  const invoice = await prisma.invoice.findFirst({ where: { id: invoiceId, companyId } });
  if (!invoice) throw new AuthError("That invoice is not in your company.");
  if (invoice.amountPaidCents > 0) throw new AuthError("Refund recorded payments before voiding this invoice.");
  if (invoice.status === "VOID") return invoice;
  return prisma.invoice.update({ where: { id: invoiceId }, data: { status: "VOID", balanceCents: 0 } });
}

export async function getPublicInvoice(token: string) {
  const invoice = await prisma.invoice.findUnique({
    where: { publicToken: token },
    include: invoiceInclude,
  });
  if (!invoice || invoice.status === "DRAFT" || invoice.status === "VOID") return null;
  return invoice;
}

export async function markInvoiceViewed(token: string) {
  const invoice = await getPublicInvoice(token);
  if (!invoice) return null;
  if (invoice.status === "SENT") {
    await prisma.invoice.update({ where: { id: invoice.id }, data: { status: "VIEWED", viewedAt: new Date() } });
    return getPublicInvoice(token);
  }
  return invoice;
}

export async function payInvoiceByToken(
  token: string,
  input: { amountCents: number; payerName: string; baseUrl: string },
) {
  const invoice = await getPublicInvoice(token);
  if (!invoice) throw new AuthError("This invoice link is not active.");
  if (invoice.balanceCents <= 0) throw new AuthError("This invoice is already paid.");
  if (!input.payerName.trim()) throw new AuthError("Add the name to put on the payment.");
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new AuthError("Enter an amount to pay.");
  }
  if (input.amountCents > invoice.balanceCents) {
    throw new AuthError("That amount is more than the balance due.");
  }
  if (!invoice.allowCardPayments) throw new AuthError("Card payments are disabled for this invoice");
  if (invoice.company.stripeConnectStatus === "CONNECTED" && invoice.company.stripeConnectChargesEnabled && invoice.company.stripeConnectAccountId) {
    const { createInvoiceConnectCheckout } = await import("@/server/invoice-payments");
    const checkout = await createInvoiceConnectCheckout({ invoiceId: invoice.id, token, baseUrl: input.baseUrl });
    return { mode: "stripe" as const, url: checkout.url };
  }
  throw new AuthError("Card checkout is not available for this invoice. Use the payment methods on the invoice, or contact the company.");
}

export async function recordStripePayment(invoiceId: string, amountCents: number, reference: string) {
  const existing = await prisma.payment.findFirst({ where: { reference, invoiceId } });
  if (existing) return existing;
  const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!invoice || invoice.status === "VOID" || invoice.balanceCents <= 0) return null;
  const amount = Math.min(amountCents, invoice.balanceCents);
  if (amount <= 0) return null;
  await prisma.payment.create({
    data: {
      companyId: invoice.companyId,
      invoiceId,
      amountCents: amount,
      method: "CARD",
      reference,
      note: "Paid with Stripe Checkout",
      receivedAt: new Date(),
      source: "STRIPE",
    },
  });
  return refreshInvoice(invoiceId);
}

export async function confirmCheckout(token: string, sessionId: string) {
  const invoice = await prisma.invoice.findUnique({ where: { publicToken: token }, include: { company: true } });
  if (!invoice) return;
  const stripe = (await import("@/lib/stripe")).stripeClient();
  if (stripe && invoice.company.stripeConnectAccountId) {
    const session = await stripe.checkout.sessions.retrieve(sessionId, undefined, { stripeAccount: invoice.company.stripeConnectAccountId });
    if (session.payment_status !== "paid" || session.metadata?.invoiceId !== invoice.id) return;
    const { recordConnectPayment } = await import("@/server/invoice-payments");
    await recordConnectPayment({
      invoiceId: invoice.id,
      amountCents: session.amount_total ?? 0,
      sessionId: session.id,
      paymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id,
      feeCents: invoice.platformFeeCents,
    });
    return;
  }
  const { readPaidCheckout } = await import("@/lib/stripe");
  const paid = await readPaidCheckout(sessionId);
  if (!paid || paid.invoiceId !== invoice.id) return;
  await recordStripePayment(invoice.id, paid.amountCents, paid.reference);
}
