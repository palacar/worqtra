import type { VendorPayoutProvider } from "@prisma/client";
import { prisma } from "@/lib/db";
import { addDateKey, dateKeyEndExclusive, dateKeyStart, mondayKey, todayKey, weekRange } from "@/lib/dates";
import { money } from "@/lib/format";
import { assertMasterAbility, AuthError, ForbiddenError, type Viewer } from "@/lib/guards";
import { deliverEmail } from "@/lib/mail";
import { decryptPayoutBank, maskPayoutAccount } from "@/lib/payout-crypto";
import { stripeConfigured } from "@/lib/stripe";

export const MERCURY_UNAVAILABLE = "Connect Mercury API keys in Render to send free one-click ACH payouts.";
export const STRIPE_PAYOUT_UNAVAILABLE = "Connect Stripe keys in Render to send Global Payouts.";

export type PayoutPeriod = "this-week" | "last-week" | "all" | "custom";

function assertRevenue(viewer: Viewer) {
  assertMasterAbility(viewer, "revenue");
}

function assertOwnerPayout(viewer: Viewer) {
  assertRevenue(viewer);
  if (!viewer.isMasterOwner) throw new ForbiddenError("Forbidden");
}

export function mercuryConfigured() {
  return Boolean(process.env.MERCURY_API_TOKEN && process.env.MERCURY_ACCOUNT_ID);
}

function periodBounds(period: PayoutPeriod, from?: string, to?: string) {
  const today = todayKey();
  if (period === "all") return { start: null as Date | null, end: null as Date | null, from: "", to: "" };
  if (period === "custom" && from && to) return { start: dateKeyStart(from), end: dateKeyEndExclusive(to), from, to };
  if (period === "last-week") {
    const thisMonday = mondayKey(today);
    const startKey = addDateKey(thisMonday, -7);
    const endKey = addDateKey(thisMonday, -1);
    return { start: dateKeyStart(startKey), end: dateKeyEndExclusive(endKey), from: startKey, to: endKey };
  }
  const week = weekRange(today);
  return { start: dateKeyStart(week.from), end: dateKeyEndExclusive(week.to), from: week.from, to: week.to };
}

function completedAt(order: { linkedJob: { status: string; updatedAt: Date } | null; acceptedAt: Date | null }) {
  if (order.linkedJob?.status === "COMPLETED") return order.linkedJob.updatedAt;
  return order.acceptedAt;
}

export async function getWeeklyPayoutRollup(
  viewer: Viewer,
  filters: { period?: PayoutPeriod; from?: string; to?: string; completedOnly?: boolean } = {},
) {
  assertRevenue(viewer);
  const period = filters.period ?? "this-week";
  const completedOnly = filters.completedOnly !== false;
  const bounds = periodBounds(period, filters.from, filters.to);
  const orders = await prisma.workOpportunity.findMany({
    where: {
      status: "ACCEPTED",
      vendorPayoutId: null,
      payoutCents: { gt: 0 },
      acceptedCompanyId: { not: null },
    },
    include: {
      acceptedCompany: true,
      linkedJob: { select: { status: true, updatedAt: true } },
    },
    orderBy: { acceptedAt: "asc" },
  });
  const unpaid = orders.filter((order) => {
    const done = order.linkedJob?.status === "COMPLETED";
    if (completedOnly && !done) return false;
    const when = completedAt(order);
    if (!when) return false;
    if (bounds.start && when < bounds.start) return false;
    if (bounds.end && when >= bounds.end) return false;
    return true;
  });
  const groups = new Map<string, typeof unpaid>();
  for (const order of unpaid) {
    const id = order.acceptedCompanyId!;
    groups.set(id, [...(groups.get(id) ?? []), order]);
  }
  const vendors = [...groups.entries()].map(([companyId, rows]) => {
    const company = rows[0]!.acceptedCompany!;
    const achReady = Boolean(company.payoutBankEncrypted && company.payoutAccountLast4);
    const stripeReady = Boolean(company.stripeConnectAccountId && company.stripeConnectPayoutsEnabled);
    return {
      companyId,
      companyName: company.name,
      workOrderCount: rows.length,
      amountCents: rows.reduce((sum, row) => sum + (row.payoutCents ?? 0), 0),
      readiness: achReady ? `ACH ready ••••${company.payoutAccountLast4}` : stripeReady ? "Stripe Connect ready" : "No bank info yet",
      achReady,
      stripeReady,
      bankName: company.payoutBankName,
      accountType: company.payoutAccountType,
      routingLast4: company.payoutRoutingLast4,
      accountLast4: company.payoutAccountLast4,
      workOrders: rows.map((row) => ({
        id: row.id,
        workOrderNumber: row.workOrderNumber,
        title: row.title,
        payoutCents: row.payoutCents ?? 0,
        completedAt: completedAt(row),
        jobStatus: row.linkedJob?.status ?? "",
      })),
    };
  });
  return {
    period,
    from: bounds.from,
    to: bounds.to,
    completedOnly,
    vendors: vendors.sort((a, b) => a.companyName.localeCompare(b.companyName)),
    mercuryReady: mercuryConfigured(),
    stripeReady: stripeConfigured(),
    mercuryNotice: mercuryConfigured() ? null : MERCURY_UNAVAILABLE,
    stripeNotice: stripeConfigured() ? null : STRIPE_PAYOUT_UNAVAILABLE,
  };
}

export async function listVendorPayoutHistory(viewer: Viewer, companyId?: string) {
  if (viewer.role === "MASTER") assertRevenue(viewer);
  const where = viewer.role === "MASTER" ? (companyId ? { companyId } : {}) : { companyId: viewer.companyId ?? "" };
  if (viewer.role !== "MASTER" && viewer.role !== "ADMIN" && viewer.role !== "MANAGER") {
    throw new AuthError("Only admins and managers can view payout history.");
  }
  const rows = await prisma.vendorPayout.findMany({
    where,
    include: { company: { select: { name: true } }, workOrders: { select: { workOrderNumber: true } } },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((row) => ({
    id: row.id,
    date: row.paidAt ?? row.createdAt,
    companyId: row.companyId,
    companyName: row.company.name,
    workOrders: row.workOrders.map((order) => order.workOrderNumber),
    amountCents: row.amountCents,
    provider: row.provider,
    status: row.status,
    reference: row.providerReference,
    note: row.note,
  }));
}

async function unpaidOrdersForCompany(companyId: string, workOrderIds: string[]) {
  const orders = await prisma.workOpportunity.findMany({
    where: {
      id: { in: workOrderIds },
      acceptedCompanyId: companyId,
      status: "ACCEPTED",
      vendorPayoutId: null,
      payoutCents: { gt: 0 },
    },
  });
  if (orders.length !== workOrderIds.length) throw new AuthError("One or more work orders are already paid or not eligible.");
  return orders;
}

async function sendPayoutReceipt(companyId: string, payout: { amountCents: number; provider: string; providerReference: string | null }, workOrders: { workOrderNumber: string; title: string; payoutCents: number | null }[]) {
  const admins = await prisma.user.findMany({ where: { companyId, role: "ADMIN", active: true }, select: { email: true } });
  const lines = workOrders.map((order) => `${order.workOrderNumber} · ${order.title} · ${money(order.payoutCents ?? 0)}`).join("\n");
  const text = `Worqtra recorded a vendor payout of ${money(payout.amountCents)}.\nMethod: ${payout.provider}\nReference: ${payout.providerReference || "—"}\n\n${lines}`;
  for (const admin of admins) {
    await deliverEmail({
      to: admin.email,
      subject: "Worqtra weekly vendor payout",
      from: "Worqtra <notifications@worqtra.com>",
      text,
      html: `<p>Worqtra recorded a vendor payout of <strong>${money(payout.amountCents)}</strong>.</p><p>Method: ${payout.provider}<br>Reference: ${payout.providerReference || "—"}</p><pre>${lines}</pre>`,
    });
  }
}

async function createPaidPayout(input: {
  viewer: Viewer;
  companyId: string;
  workOrderIds: string[];
  provider: VendorPayoutProvider;
  reference?: string;
  note?: string;
  periodStart?: Date | null;
  periodEnd?: Date | null;
  status?: "PAID" | "PROCESSING" | "FAILED";
  errorMessage?: string | null;
}) {
  const orders = await unpaidOrdersForCompany(input.companyId, input.workOrderIds);
  const amountCents = orders.reduce((sum, order) => sum + (order.payoutCents ?? 0), 0);
  const payout = await prisma.$transaction(async (tx) => {
    const created = await tx.vendorPayout.create({
      data: {
        companyId: input.companyId,
        periodStart: input.periodStart ?? null,
        periodEnd: input.periodEnd ?? null,
        amountCents,
        provider: input.provider,
        status: input.status ?? "PAID",
        providerReference: input.reference?.trim() || null,
        note: input.note?.trim() || null,
        errorMessage: input.errorMessage ?? null,
        paidAt: (input.status ?? "PAID") === "PAID" ? new Date() : null,
        createdByUserId: input.viewer.userId,
      },
    });
    const linked = await tx.workOpportunity.updateMany({
      where: { id: { in: orders.map((order) => order.id) }, vendorPayoutId: null },
      data: { vendorPayoutId: created.id, paidOutAt: (input.status ?? "PAID") === "PAID" ? new Date() : null },
    });
    if (linked.count !== orders.length) throw new AuthError("One or more work orders were already paid.");
    return created;
  });
  if (payout.status === "PAID") await sendPayoutReceipt(input.companyId, payout, orders);
  return payout;
}

export async function recordManualPayout(
  viewer: Viewer,
  input: {
    companyId: string;
    workOrderIds: string[];
    provider: "MANUAL_ACH" | "CHECK" | "OTHER";
    reference?: string;
    note?: string;
    periodStart?: Date | null;
    periodEnd?: Date | null;
  },
) {
  assertOwnerPayout(viewer);
  if (!input.workOrderIds.length) throw new AuthError("Choose at least one work order.");
  return createPaidPayout({ ...input, viewer, status: "PAID" });
}

async function mercuryFetch(path: string, init: RequestInit) {
  const response = await fetch(`https://api.mercury.com/api/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.MERCURY_API_TOKEN}`,
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const body = (await response.json().catch(() => ({}))) as { id?: string; message?: string; error?: string };
  if (!response.ok) throw new AuthError(body.message || body.error || "Mercury payout failed.");
  return body;
}

export async function sendMercuryPayout(
  viewer: Viewer,
  input: { companyId: string; workOrderIds: string[]; periodStart?: Date | null; periodEnd?: Date | null },
) {
  assertOwnerPayout(viewer);
  if (!mercuryConfigured()) throw new AuthError(MERCURY_UNAVAILABLE);
  const company = await prisma.company.findUnique({ where: { id: input.companyId } });
  if (!company?.payoutBankEncrypted) throw new AuthError("This vendor has no ACH payout account yet.");
  const bank = decryptPayoutBank(company.payoutBankEncrypted);
  let recipientId = company.mercuryRecipientId;
  if (!recipientId) {
    const recipient = await mercuryFetch("/recipients", {
      method: "POST",
      body: JSON.stringify({
        name: company.payoutAccountHolder || company.name,
        emails: [company.email],
        paymentMethod: "ach",
        electronicRoutingInfo: {
          accountNumber: bank.accountNumber,
          routingNumber: bank.routingNumber,
          electronicAccountType: company.payoutAccountType === "SAVINGS" ? "businessSavings" : "businessChecking",
        },
      }),
    });
    recipientId = recipient.id ?? null;
    if (!recipientId) throw new AuthError("Mercury did not return a recipient id.");
    await prisma.company.update({ where: { id: company.id }, data: { mercuryRecipientId: recipientId } });
  }
  const payout = await createPaidPayout({
    viewer,
    companyId: company.id,
    workOrderIds: input.workOrderIds,
    provider: "MERCURY_ACH",
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    status: "PROCESSING",
  });
  try {
    const transfer = await mercuryFetch(`/account/${process.env.MERCURY_ACCOUNT_ID}/transactions`, {
      method: "POST",
      body: JSON.stringify({
        recipientId,
        amount: payout.amountCents / 100,
        paymentMethod: "ach",
        idempotencyKey: `worqtra-payout-${payout.id}`,
        note: `Worqtra vendor payout ${payout.id}`,
      }),
    });
    const paid = await prisma.vendorPayout.update({
      where: { id: payout.id },
      data: { status: "PAID", paidAt: new Date(), providerReference: transfer.id ?? null },
    });
    await prisma.workOpportunity.updateMany({ where: { vendorPayoutId: payout.id }, data: { paidOutAt: new Date() } });
    const orders = await prisma.workOpportunity.findMany({ where: { vendorPayoutId: payout.id } });
    await sendPayoutReceipt(company.id, paid, orders);
    return paid;
  } catch (error) {
    await prisma.vendorPayout.update({
      where: { id: payout.id },
      data: { status: "FAILED", errorMessage: error instanceof Error ? error.message : "Mercury payout failed." },
    });
    await prisma.workOpportunity.updateMany({ where: { vendorPayoutId: payout.id }, data: { vendorPayoutId: null, paidOutAt: null } });
    throw error instanceof AuthError ? error : new AuthError("Mercury payout failed.");
  }
}

export async function sendStripeGlobalPayout(
  viewer: Viewer,
  input: { companyId: string; workOrderIds: string[]; periodStart?: Date | null; periodEnd?: Date | null },
) {
  assertOwnerPayout(viewer);
  if (!stripeConfigured()) throw new AuthError(STRIPE_PAYOUT_UNAVAILABLE);
  const company = await prisma.company.findUnique({ where: { id: input.companyId } });
  if (!company) throw new AuthError("That vendor was not found.");
  if (!company.stripePayoutRecipientId && !company.payoutBankEncrypted) {
    throw new AuthError("This vendor has no Stripe payout recipient or ACH account yet.");
  }
  const payout = await createPaidPayout({
    viewer,
    companyId: company.id,
    workOrderIds: input.workOrderIds,
    provider: "STRIPE_GLOBAL_PAYOUT",
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    status: "PROCESSING",
  });
  try {
    const response = await fetch("https://api.stripe.com/v1/payouts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
        "content-type": "application/x-www-form-urlencoded",
        "Idempotency-Key": `worqtra-payout-${payout.id}`,
      },
      body: new URLSearchParams({
        amount: String(payout.amountCents),
        currency: "usd",
        description: `Worqtra vendor payout ${payout.id}`,
      }),
    });
    const body = (await response.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
    if (!response.ok || !body.id) throw new AuthError(body.error?.message || "Stripe Global Payout failed.");
    const paid = await prisma.vendorPayout.update({
      where: { id: payout.id },
      data: { status: "PAID", paidAt: new Date(), providerReference: body.id },
    });
    await prisma.workOpportunity.updateMany({ where: { vendorPayoutId: payout.id }, data: { paidOutAt: new Date() } });
    const orders = await prisma.workOpportunity.findMany({ where: { vendorPayoutId: payout.id } });
    await sendPayoutReceipt(company.id, paid, orders);
    return paid;
  } catch (error) {
    await prisma.vendorPayout.update({
      where: { id: payout.id },
      data: { status: "FAILED", errorMessage: error instanceof Error ? error.message : "Stripe Global Payout failed." },
    });
    await prisma.workOpportunity.updateMany({ where: { vendorPayoutId: payout.id }, data: { vendorPayoutId: null, paidOutAt: null } });
    throw error instanceof AuthError ? error : new AuthError("Stripe Global Payout failed.");
  }
}

export async function exportWeeklyPayoutCsv(
  viewer: Viewer,
  filters: { period?: PayoutPeriod; from?: string; to?: string; completedOnly?: boolean } = {},
) {
  const rollup = await getWeeklyPayoutRollup(viewer, filters);
  const header = "Company,Work Orders,Total Owed,Bank Name,Account Type,Routing Last 4,Account Last 4";
  const lines = rollup.vendors.map((vendor) =>
    [
      vendor.companyName,
      vendor.workOrders.map((order) => order.workOrderNumber).join(" "),
      (vendor.amountCents / 100).toFixed(2),
      vendor.bankName ?? "",
      vendor.accountType ?? "",
      vendor.routingLast4 ?? "",
      vendor.accountLast4 ?? "",
    ]
      .map((value) => `"${String(value).replaceAll('"', '""')}"`)
      .join(","),
  );
  return [header, ...lines].join("\n");
}

export function payoutReadinessLabel(company: { payoutAccountLast4?: string | null; stripeConnectPayoutsEnabled?: boolean | null }) {
  if (company.payoutAccountLast4) return `ACH ready ••••${company.payoutAccountLast4}`;
  if (company.stripeConnectPayoutsEnabled) return "Stripe Connect ready";
  return "No bank info yet";
}

export { maskPayoutAccount };
