import { prisma } from "@/lib/db";
import { accessRole, assertCompany, AuthError, ForbiddenError, type Viewer } from "@/lib/guards";
import {
  normalizeCashApp,
  normalizePaypal,
  normalizeVenmo,
  normalizeZelle,
} from "@/lib/payment-methods";
import { CONNECT_UNAVAILABLE, connectCheckoutRequest, connectStatusFromAccount, createConnectAccount, createConnectAccountLink, createConnectInvoiceCheckout, retrieveConnectAccount, stripeConfigured } from "@/lib/stripe-connect";
import { feeForAmount } from "@/server/platform-settings";
import { requireActiveCompany } from "@/server/scope";
import { getPublicInvoice, recordStripePayment } from "@/server/invoices";

function assertOffice(viewer: Viewer) {
  const role = accessRole(viewer);
  if (role !== "ADMIN" && role !== "MANAGER") throw new AuthError("Only admins and managers can manage invoice payments.");
  return assertCompany(viewer);
}

export async function savePaymentMethods(
  viewer: Viewer,
  input: {
    paypalLink?: string;
    venmoHandle?: string;
    cashAppTag?: string;
    zelleInfo?: string;
    paymentInstructions?: string;
    acceptCash?: boolean;
    acceptCheck?: boolean;
    checkPayableTo?: string;
  },
) {
  const companyId = assertOffice(viewer);
  await requireActiveCompany(companyId, viewer);
  try {
    return prisma.company.update({
      where: { id: companyId },
      data: {
        paypalLink: input.paypalLink?.trim() ? normalizePaypal(input.paypalLink) : null,
        venmoHandle: input.venmoHandle?.trim() ? normalizeVenmo(input.venmoHandle) : null,
        cashAppTag: input.cashAppTag?.trim() ? normalizeCashApp(input.cashAppTag) : null,
        zelleInfo: input.zelleInfo?.trim() ? normalizeZelle(input.zelleInfo) : null,
        paymentInstructions: input.paymentInstructions?.trim() || null,
        acceptCash: input.acceptCash !== false,
        acceptCheck: input.acceptCheck !== false,
        checkPayableTo: input.checkPayableTo?.trim() || null,
      },
    });
  } catch (error) {
    throw new AuthError(error instanceof Error ? error.message : "Payment methods could not be saved.");
  }
}

export async function startConnectOnboarding(viewer: Viewer, baseUrl: string) {
  const companyId = assertOffice(viewer);
  const company = await requireActiveCompany(companyId, viewer);
  if (!stripeConfigured()) {
    return { ok: true as const, configured: false, notice: CONNECT_UNAVAILABLE, url: null as string | null };
  }
  let accountId = company.stripeConnectAccountId;
  if (!accountId) {
    const account = await createConnectAccount(company);
    if (!account) return { ok: true as const, configured: false, notice: CONNECT_UNAVAILABLE, url: null };
    accountId = account.id;
    await prisma.company.update({
      where: { id: companyId },
      data: { stripeConnectAccountId: accountId, stripeConnectStatus: "PENDING" },
    });
  }
  const link = await createConnectAccountLink(accountId, baseUrl);
  if (!link?.url) throw new AuthError("Stripe onboarding could not be started.");
  return { ok: true as const, configured: true, notice: null, url: link.url };
}

export async function refreshConnectStatus(viewer: Viewer) {
  const companyId = assertOffice(viewer);
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new AuthError("Company not found.");
  if (!company.stripeConnectAccountId || !stripeConfigured()) return company;
  const account = await retrieveConnectAccount(company.stripeConnectAccountId);
  if (!account) return company;
  const next = connectStatusFromAccount(account);
  return prisma.company.update({
    where: { id: companyId },
    data: {
      stripeConnectStatus: next.status,
      stripeConnectChargesEnabled: next.charges,
      stripeConnectPayoutsEnabled: next.payouts,
    },
  });
}

export async function disconnectConnect(viewer: Viewer) {
  const companyId = assertOffice(viewer);
  await requireActiveCompany(companyId, viewer);
  return prisma.company.update({
    where: { id: companyId },
    data: {
      stripeConnectAccountId: null,
      stripeConnectStatus: "NOT_CONNECTED",
      stripeConnectChargesEnabled: false,
      stripeConnectPayoutsEnabled: false,
    },
  });
}

export async function createInvoiceConnectCheckout(input: {
  invoiceId: string;
  token?: string;
  portalToken?: string;
  baseUrl: string;
}) {
  let invoice = input.token ? await getPublicInvoice(input.token) : null;
  if (!invoice && input.portalToken) {
    const client = await prisma.client.findFirst({ where: { portalToken: input.portalToken } });
    if (client) {
      const found = await prisma.invoice.findFirst({
        where: { id: input.invoiceId, clientId: client.id, companyId: client.companyId, status: { notIn: ["DRAFT", "VOID"] } },
      });
      if (found) invoice = await getPublicInvoice(found.publicToken);
    }
  }
  if (!invoice || invoice.id !== input.invoiceId) throw new AuthError("This invoice link is not active.");
  if (invoice.balanceCents <= 0) throw new AuthError("This invoice is already paid.");
  if (!invoice.allowCardPayments) throw new ForbiddenError("Card payments are disabled for this invoice");
  if (!invoice.company.stripeConnectAccountId || !invoice.company.stripeConnectChargesEnabled) {
    throw new AuthError("Card and ACH checkout is not available for this invoice.");
  }
  if (!stripeConfigured()) throw new AuthError(CONNECT_UNAVAILABLE);
  const feeCents = await feeForAmount(invoice.balanceCents);
  const successBase = input.portalToken
    ? `${input.baseUrl}/portal/${input.portalToken}/invoices/${invoice.id}`
    : `${input.baseUrl}/p/i/${invoice.publicToken}`;
  const params = connectCheckoutRequest({
    invoiceId: invoice.id,
    companyId: invoice.companyId,
    number: invoice.number,
    companyName: invoice.company.name,
    amountCents: invoice.balanceCents,
    feeCents,
    email: invoice.client.email,
    successUrl: `${successBase}?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${successBase}?checkout=cancel`,
  });
  const session = await createConnectInvoiceCheckout(invoice.company.stripeConnectAccountId, params);
  if (!session?.url) throw new AuthError("Checkout could not be started.");
  await prisma.invoice.update({
    where: { id: invoice.id },
    data: { stripeCheckoutSessionId: session.id, platformFeeCents: feeCents },
  });
  return { url: session.url, sessionId: session.id, feeCents, params, stripeAccount: invoice.company.stripeConnectAccountId };
}

export async function recordConnectPayment(input: {
  invoiceId: string;
  amountCents: number;
  sessionId: string;
  paymentIntentId?: string | null;
  feeCents?: number | null;
}) {
  const existing = await prisma.payment.findFirst({
    where: { OR: [{ stripeCheckoutSessionId: input.sessionId }, { reference: input.sessionId }] },
  });
  if (existing) return existing;
  const invoice = await prisma.invoice.findUnique({ where: { id: input.invoiceId } });
  if (!invoice || invoice.status === "VOID") return null;
  if (invoice.stripeCheckoutSessionId === input.sessionId && invoice.status === "PAID") {
    return prisma.payment.findFirst({ where: { invoiceId: invoice.id, reference: input.sessionId } });
  }
  const feeCents = input.feeCents ?? invoice.platformFeeCents ?? 0;
  await recordStripePayment(invoice.id, input.amountCents, input.sessionId);
  await prisma.payment.updateMany({
    where: { invoiceId: invoice.id, reference: input.sessionId },
    data: {
      platformFeeCents: feeCents,
      stripeCheckoutSessionId: input.sessionId,
      stripePaymentIntentId: input.paymentIntentId ?? null,
    },
  });
  await prisma.invoice.update({
    where: { id: invoice.id },
    data: {
      paidAt: new Date(),
      platformFeeCents: feeCents,
      stripeCheckoutSessionId: input.sessionId,
      stripePaymentIntentId: input.paymentIntentId ?? null,
    },
  });
  return prisma.payment.findFirst({ where: { invoiceId: invoice.id, reference: input.sessionId } });
}

export async function syncConnectAccount(accountId: string, account: { charges_enabled?: boolean | null; payouts_enabled?: boolean | null; details_submitted?: boolean | null }) {
  const next = connectStatusFromAccount(account);
  await prisma.company.updateMany({
    where: { stripeConnectAccountId: accountId },
    data: {
      stripeConnectStatus: next.status,
      stripeConnectChargesEnabled: next.charges,
      stripeConnectPayoutsEnabled: next.payouts,
    },
  });
}
