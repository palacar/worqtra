import { hash } from "bcryptjs";
import { z } from "zod";
import type { Plan, SubscriptionStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { addDateKey, dateKeyToNoonUtc, todayKey } from "@/lib/dates";
import { AuthError, assertCan, type Viewer } from "@/lib/guards";
import { billedMonthlyCents, skipsPayment } from "@/lib/billing";
import { type PlanId } from "@/lib/plans";
import { assertPlanFitsStaff } from "@/server/seats";
import { redeemPromoForCompany, validatePromoCode } from "@/server/promos";
import { activateStripeSubscription, ensureStripeCoupon, mapStripeStatus, stripeConfigured } from "@/lib/stripe";
import { slugify } from "@/lib/utils";
import { uploadsRoot } from "@/lib/storage";
import fs from "fs";
import path from "path";

function assertMaster(viewer: Viewer) {
  assertCan(viewer, "tenants.manage");
  if (viewer.role !== "MASTER") throw new AuthError("Only the platform master can do that.");
}

export async function listTenants(viewer: Viewer) {
  assertMaster(viewer);
  const companies = await prisma.company.findMany({
    include: {
      users: { where: { active: true, role: { in: ["ADMIN", "MANAGER", "TECHNICIAN"] } }, select: { id: true } },
      billingEvents: { orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: { name: "asc" },
  });
  return companies.map((company) => ({
    id: company.id,
    name: company.name,
    slug: company.slug,
    email: company.email,
    status: company.status,
    plan: company.plan,
    subscriptionStatus: company.subscriptionStatus,
    billingMode: company.billingMode,
    currentPeriodEnd: company.currentPeriodEnd,
    activeUsers: company.users.length,
    monthlyCents: billedMonthlyCents(company),
    comped: company.comped,
    billingLabel: company.comped ? "Comped · $0/mo" : null,
    latestEvent: company.billingEvents[0]?.message ?? "",
  }));
}

export async function getTenant(viewer: Viewer, id: string) {
  assertMaster(viewer);
  const company = await prisma.company.findUnique({
    where: { id },
    include: {
      users: { select: { id: true, name: true, email: true, role: true, active: true }, orderBy: { name: "asc" } },
      billingEvents: { orderBy: { createdAt: "desc" }, take: 20 },
    },
  });
  if (!company) return null;
  const activeUsers = company.users.filter((user) => user.active && user.role !== "MASTER").length;
  return { ...company, activeUsers, monthlyCents: billedMonthlyCents(company), stripeConfigured: stripeConfigured() };
}

const createSchema = z.object({
  name: z.string().trim().min(2).max(160),
  email: z.string().trim().email(),
  plan: z.enum(["STARTER", "GROWTH", "BUSINESS"]),
  adminName: z.string().trim().min(1).max(120),
  adminEmail: z.string().trim().email(),
  adminPassword: z.string().min(8),
  phone: z.string().max(40).optional().default(""),
  city: z.string().max(80).optional().default(""),
  state: z.string().max(40).optional().default(""),
  comped: z.boolean().optional().default(false),
  promoCode: z.string().max(40).optional().default(""),
});

export async function createTenant(viewer: Viewer, input: unknown) {
  assertMaster(viewer);
  const data = createSchema.parse(input);
  if (data.promoCode.trim()) await validatePromoCode(data.promoCode, data.plan);
  let slug = slugify(data.name);
  const clash = await prisma.company.findUnique({ where: { slug } });
  if (clash) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
  const periodEnd = dateKeyToNoonUtc(addDateKey(todayKey(), 14));
  const company = await prisma.company.create({
    data: {
      name: data.name,
      slug,
      email: data.email.toLowerCase(),
      phone: data.phone || "",
      city: data.city || "",
      state: data.state || "",
      plan: data.plan,
      subscriptionStatus: data.comped ? "ACTIVE" : "TRIALING",
      billingMode: "STUB",
      currentPeriodEnd: periodEnd,
      comped: data.comped,
      estimateTerms: "This estimate is valid for 30 days. Work is scheduled after approval.",
      invoiceTerms: "Payment is due within 14 days of the invoice date.",
    },
  });
  await prisma.user.create({
    data: {
      companyId: company.id,
      name: data.adminName,
      email: data.adminEmail.toLowerCase(),
      passwordHash: await hash(data.adminPassword, 10),
      role: "ADMIN",
    },
  });
  let promoNote = "";
  if (data.promoCode.trim()) {
    const promo = await redeemPromoForCompany(company.id, data.promoCode, data.plan);
    promoNote = ` Promo ${promo.code} applied: ${promo.description}.`;
  }
  await prisma.billingEvent.create({
    data: {
      companyId: company.id,
      message: data.comped
        ? `Opened on the ${data.plan} plan as Comped · $0/mo forever. No subscription charge.${promoNote}`
        : `Opened on the ${data.plan} plan. Trial through ${periodEnd.toISOString().slice(0, 10)}. No Stripe charge in stub mode.${promoNote}`,
    },
  });
  return company;
}

export async function setTenantComped(viewer: Viewer, companyId: string, comped: boolean) {
  assertMaster(viewer);
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new AuthError("Company not found.");
  await prisma.company.update({
    where: { id: companyId },
    data: {
      comped,
      subscriptionStatus: comped ? "ACTIVE" : company.subscriptionStatus,
      billingMode: comped ? "STUB" : company.billingMode,
    },
  });
  await logEvent(
    companyId,
    comped
      ? "Company marked Comped · $0/mo forever. No subscription charge."
      : "Comped status revoked. The company returns to normal paid billing for its plan tier.",
  );
}

async function logEvent(companyId: string, message: string) {
  await prisma.billingEvent.create({ data: { companyId, message } });
}

export async function setTenantPlan(viewer: Viewer, companyId: string, plan: Plan) {
  assertMaster(viewer);
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new AuthError("Company not found.");
  await assertPlanFitsStaff(companyId, plan as PlanId);
  await prisma.company.update({ where: { id: companyId }, data: { plan } });
  await logEvent(companyId, `Plan set to ${plan}. ${company.billingMode === "STRIPE" ? "Activate to sync Stripe." : "Stub mode, nothing was charged."}`);
}

export async function setTenantSubscription(viewer: Viewer, companyId: string, status: SubscriptionStatus) {
  assertMaster(viewer);
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    include: { users: { where: { active: true, role: { in: ["ADMIN", "MANAGER", "TECHNICIAN"] } }, select: { id: true } } },
  });
  if (!company) throw new AuthError("Company not found.");
  if (status === "ACTIVE" && (company.comped || skipsPayment(company))) {
    await prisma.company.update({
      where: { id: companyId },
      data: { subscriptionStatus: "ACTIVE", billingMode: "STUB", stripeSubscriptionId: company.comped || skipsPayment(company) ? null : company.stripeSubscriptionId },
    });
    await logEvent(companyId, company.comped ? "Marked active as Comped · $0/mo. No card was charged." : "Marked active at $0/mo from the current promo. No card was charged.");
    return;
  }
  if (status === "ACTIVE" && stripeConfigured()) {
    let couponId: string | null = null;
    if (company.promoCodeId && !company.promoRevokedAt) {
      const promo = await prisma.promoCode.findUnique({ where: { id: company.promoCodeId } });
      if (promo) couponId = promo.stripeCouponId ?? (await ensureStripeCoupon(promo));
    }
    const stripeResult = await activateStripeSubscription({
      companyId: company.id,
      name: company.name,
      email: company.email,
      plan: company.plan as PlanId,
      stripeCustomerId: company.stripeCustomerId,
      stripeSubscriptionId: company.stripeSubscriptionId,
      skipCharge: false,
      couponId,
    });
    if (stripeResult.mode === "stripe") {
      await prisma.company.update({
        where: { id: companyId },
        data: {
          billingMode: "STRIPE",
          stripeCustomerId: stripeResult.customerId,
          stripeSubscriptionId: stripeResult.subscriptionId,
          subscriptionStatus: mapStripeStatus(stripeResult.status),
          currentPeriodEnd: stripeResult.periodEnd,
        },
      });
      await logEvent(companyId, `Stripe subscription ${stripeResult.subscriptionId} is ${stripeResult.status}.`);
      return;
    }
  }
  const periodEnd = status === "ACTIVE" || status === "TRIALING" ? dateKeyToNoonUtc(addDateKey(todayKey(), status === "TRIALING" ? 14 : 30)) : company.currentPeriodEnd;
  await prisma.company.update({
    where: { id: companyId },
    data: { subscriptionStatus: status, billingMode: stripeConfigured() ? company.billingMode : "STUB", currentPeriodEnd: periodEnd },
  });
  await logEvent(
    companyId,
    status === "ACTIVE"
      ? `Marked active in stub mode. Monthly amount follows ${company.plan} for ${company.users.length} staff users. No card was charged.`
      : `Subscription marked ${status}.`,
  );
}

export async function setTenantAccess(viewer: Viewer, companyId: string, suspended: boolean) {
  assertMaster(viewer);
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new AuthError("Company not found.");
  await prisma.company.update({
    where: { id: companyId },
    data: { status: suspended ? "SUSPENDED" : "ACTIVE" },
  });
  await logEvent(companyId, suspended ? "Workspace suspended. Users can sign in and read records, but cannot create new work." : "Workspace reinstated.");
}

export async function openSupportWorkspace(viewer: Viewer, companyId: string) {
  assertMaster(viewer);
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new AuthError("Company not found.");
  return company;
}

export async function deleteTenant(viewer: Viewer, companyId: string, confirmName: string) {
  assertMaster(viewer);
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new AuthError("Company not found.");
  if (confirmName.trim() !== company.name) throw new AuthError("Type the company name to confirm deletion.");

  await prisma.$transaction(async (tx) => {
    await tx.payment.deleteMany({ where: { companyId } });
    await tx.invoiceLine.deleteMany({ where: { invoice: { companyId } } });
    await tx.invoice.deleteMany({ where: { companyId } });
    await tx.fieldPhoto.deleteMany({ where: { companyId } });
    await tx.fieldNote.deleteMany({ where: { companyId } });
    await tx.fieldCheckIn.deleteMany({ where: { companyId } });
    await tx.visit.deleteMany({ where: { companyId } });
    await tx.timeEntry.deleteMany({ where: { companyId } });
    await tx.expense.deleteMany({ where: { companyId } });
    await tx.quoteMessage.deleteMany({ where: { companyId } });
    await tx.estimateLine.deleteMany({ where: { estimate: { companyId } } });
    await tx.job.deleteMany({ where: { companyId } });
    await tx.estimate.deleteMany({ where: { companyId } });
    await tx.quoteTemplateItem.deleteMany({ where: { template: { companyId } } });
    await tx.quoteTemplate.deleteMany({ where: { companyId } });
    await tx.request.deleteMany({ where: { companyId } });
    await tx.property.deleteMany({ where: { companyId } });
    await tx.portalSession.deleteMany({ where: { client: { companyId } } });
    await tx.portalMagicLink.deleteMany({ where: { client: { companyId } } });
    await tx.client.deleteMany({ where: { companyId } });
    await tx.message.deleteMany({ where: { companyId } });
    await tx.supportTicket.deleteMany({ where: { companyId } });
    await tx.billingEvent.deleteMany({ where: { companyId } });
    await tx.promoRedemption.deleteMany({ where: { companyId } });
    await tx.user.deleteMany({ where: { companyId } });
    await tx.company.delete({ where: { id: companyId } });
  });

  const folder = path.join(uploadsRoot(), companyId);
  await fs.promises.rm(folder, { recursive: true, force: true });
  return company;
}
