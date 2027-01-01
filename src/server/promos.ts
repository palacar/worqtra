import { z } from "zod";
import type { Plan, PromoDiscountType, PromoDurationType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { billedMonthlyCents, describePromo, normalizePromoCode, promoEndsAt } from "@/lib/billing";
import { AuthError, assertMasterAbility, type Viewer } from "@/lib/guards";
import { monthlyCents, PLANS, type PlanId } from "@/lib/plans";
import { ensureStripeCoupon } from "@/lib/stripe";
import { recordSubscriptionEvent } from "@/server/subscription-events";

function assertMaster(viewer: Viewer) {
  assertMasterAbility(viewer, "promos");
}

const promoFields = z.object({
  code: z.string().trim().min(3).max(40),
  discountType: z.enum(["PERCENT", "FIXED", "FREE"]).optional().default("PERCENT"),
  percentOff: z.number().int().min(0).max(100).optional().nullable(),
  amountOffCents: z.number().int().min(1).max(1000000).optional().nullable(),
  appliesToPlan: z.enum(["STARTER", "GROWTH", "BUSINESS"]).optional().nullable(),
  durationType: z.enum(["FIRST_MONTH", "REPEATING", "FOREVER"]),
  durationMonths: z.number().int().min(1).max(60).optional().nullable(),
  maxRedemptions: z.number().int().min(1).max(100000).optional().nullable(),
  expiresAt: z.string().optional().nullable(),
});

function normalizePromoInput(input: unknown) {
  const data = promoFields.parse(input);
  const discountType = data.discountType ?? "PERCENT";
  if (discountType === "PERCENT") {
    const percentOff = data.percentOff ?? 0;
    if (percentOff < 1 || percentOff > 100) throw new AuthError("Enter a percent off from 1 to 100.");
  }
  if (discountType === "FIXED" && !data.amountOffCents) throw new AuthError("Enter a dollar amount off.");
  if (data.durationType === "REPEATING" && !data.durationMonths) {
    throw new AuthError("Repeating promo codes need a duration in months.");
  }
  const expiresAt = data.expiresAt ? new Date(data.expiresAt) : null;
  if (expiresAt && Number.isNaN(expiresAt.getTime())) throw new AuthError("Enter a valid expiration date.");
  return {
    code: normalizePromoCode(data.code),
    discountType: discountType as PromoDiscountType,
    percentOff: discountType === "FREE" ? 100 : discountType === "FIXED" ? 0 : (data.percentOff ?? 0),
    amountOffCents: discountType === "FIXED" ? data.amountOffCents ?? null : null,
    appliesToPlan: (data.appliesToPlan ?? null) as Plan | null,
    durationType: data.durationType as PromoDurationType,
    durationMonths: data.durationType === "REPEATING" ? data.durationMonths ?? null : data.durationType === "FIRST_MONTH" ? 1 : null,
    maxRedemptions: data.maxRedemptions ?? null,
    expiresAt,
  };
}

export async function listPromoCodes(viewer: Viewer) {
  assertMaster(viewer);
  const codes = await prisma.promoCode.findMany({
    include: { redemptions: { select: { id: true, revokedAt: true, company: { select: { id: true, name: true } } } } },
    orderBy: { createdAt: "desc" },
  });
  return codes.map((code) => ({
    ...code,
    usage: code.redemptions.length,
    activeRedemptions: code.redemptions.filter((item) => !item.revokedAt).length,
    description: describePromo(code),
    active: !code.revokedAt && (!code.expiresAt || code.expiresAt.getTime() > Date.now()),
  }));
}

export async function createPromoCode(viewer: Viewer, input: unknown) {
  assertMaster(viewer);
  const data = normalizePromoInput(input);
  if (!/^[A-Z0-9_-]+$/.test(data.code)) throw new AuthError("Use letters, numbers, hyphens, or underscores for the promo code.");
  const existing = await prisma.promoCode.findUnique({ where: { code: data.code } });
  if (existing) throw new AuthError("That promo code already exists.");
  const created = await prisma.promoCode.create({ data });
  const stripeCouponId = await ensureStripeCoupon(created);
  if (stripeCouponId) {
    return prisma.promoCode.update({ where: { id: created.id }, data: { stripeCouponId } });
  }
  return created;
}

export async function updatePromoCode(viewer: Viewer, id: string, input: unknown) {
  assertMaster(viewer);
  const current = await prisma.promoCode.findUnique({ where: { id }, include: { _count: { select: { redemptions: true } } } });
  if (!current) throw new AuthError("Promo code not found.");
  if (current.revokedAt) throw new AuthError("A revoked promo code cannot be edited.");
  if (current._count.redemptions > 0) throw new AuthError("A redeemed promo code cannot be edited. Revoke it and create a new one.");
  const data = normalizePromoInput(input);
  if (!/^[A-Z0-9_-]+$/.test(data.code)) throw new AuthError("Use letters, numbers, hyphens, or underscores for the promo code.");
  const clash = await prisma.promoCode.findUnique({ where: { code: data.code } });
  if (clash && clash.id !== id) throw new AuthError("That promo code already exists.");
  const updated = await prisma.promoCode.update({
    where: { id },
    data: { ...data, stripeCouponId: null },
  });
  const stripeCouponId = await ensureStripeCoupon(updated);
  if (stripeCouponId) {
    return prisma.promoCode.update({ where: { id: updated.id }, data: { stripeCouponId } });
  }
  return updated;
}

export async function revokePromoCode(viewer: Viewer, id: string) {
  assertMaster(viewer);
  const code = await prisma.promoCode.findUnique({ where: { id } });
  if (!code) throw new AuthError("Promo code not found.");
  if (code.revokedAt) return code;
  return prisma.promoCode.update({ where: { id }, data: { revokedAt: new Date() } });
}

async function loadPromo(rawCode: string) {
  const code = normalizePromoCode(rawCode);
  if (!code) throw new AuthError("Enter a promo code.");
  const promo = await prisma.promoCode.findUnique({
    where: { code },
    include: { _count: { select: { redemptions: true } } },
  });
  if (!promo) throw new AuthError("That promo code is not valid.");
  if (promo.revokedAt) throw new AuthError("That promo code has been revoked.");
  if (promo.expiresAt && promo.expiresAt.getTime() <= Date.now()) throw new AuthError("That promo code has expired.");
  if (promo.maxRedemptions != null && promo._count.redemptions >= promo.maxRedemptions) {
    throw new AuthError("That promo code has reached its redemption limit.");
  }
  return promo;
}

function assertPlanAllowed(promo: { appliesToPlan: Plan | null }, plan: PlanId) {
  if (promo.appliesToPlan && promo.appliesToPlan !== plan) {
    throw new AuthError(`This code applies to ${PLANS[promo.appliesToPlan].name}.`);
  }
}

export async function previewPromoCode(rawCode: string) {
  const promo = await loadPromo(rawCode);
  return {
    id: promo.id,
    code: promo.code,
    appliesToPlan: promo.appliesToPlan,
    discountType: promo.discountType,
    percentOff: promo.percentOff,
    amountOffCents: promo.amountOffCents,
    durationType: promo.durationType,
    durationMonths: promo.durationMonths,
    description: describePromo(promo),
  };
}

export async function validatePromoCode(rawCode: string, plan: PlanId = "STARTER") {
  const promo = await loadPromo(rawCode);
  assertPlanAllowed(promo, plan);
  const preview = {
    plan,
    promoPercentOff: promo.percentOff,
    promoDiscountType: promo.discountType,
    promoAmountOffCents: promo.amountOffCents,
    promoDurationType: promo.durationType,
    promoDurationMonths: promo.durationMonths,
    promoEndsAt: promoEndsAt(promo.durationType, promo.durationMonths),
  };
  return {
    id: promo.id,
    code: promo.code,
    appliesToPlan: promo.appliesToPlan,
    discountType: promo.discountType,
    percentOff: promo.percentOff,
    amountOffCents: promo.amountOffCents,
    durationType: promo.durationType,
    durationMonths: promo.durationMonths,
    description: describePromo(promo),
    monthlyCents: billedMonthlyCents(preview),
    standardCents: monthlyCents(plan),
    endsAt: preview.promoEndsAt,
  };
}

export async function redeemPromoForCompany(companyId: string, rawCode: string, plan: Plan) {
  const preview = await validatePromoCode(rawCode, plan as PlanId);
  const promo = await prisma.promoCode.findUnique({ where: { id: preview.id } });
  if (!promo) throw new AuthError("That promo code is not valid.");
  const endsAt = promoEndsAt(promo.durationType, promo.durationMonths);
  await prisma.$transaction([
    prisma.promoRedemption.create({
      data: { promoCodeId: promo.id, companyId },
    }),
    prisma.company.update({
      where: { id: companyId },
      data: {
        promoCodeId: promo.id,
        promoPercentOff: promo.percentOff,
        promoDiscountType: promo.discountType,
        promoAmountOffCents: promo.amountOffCents,
        promoDurationType: promo.durationType,
        promoDurationMonths: promo.durationMonths,
        promoEndsAt: endsAt,
        promoRevokedAt: null,
      },
    }),
  ]);
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (company) {
    await recordSubscriptionEvent({
      companyId,
      type: "DOWNGRADED",
      oldPlan: company.plan,
      newPlan: company.plan,
      amountCents: billedMonthlyCents(company),
    });
  }
  return preview;
}

export async function revokeCompanyDiscount(viewer: Viewer, companyId: string) {
  assertMaster(viewer);
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new AuthError("Company not found.");
  if (!company.promoCodeId || company.promoRevokedAt) throw new AuthError("This company has no active promo discount.");
  const now = new Date();
  await prisma.$transaction([
    prisma.company.update({
      where: { id: companyId },
      data: { promoRevokedAt: now },
    }),
    prisma.promoRedemption.updateMany({
      where: { companyId, revokedAt: null },
      data: { revokedAt: now },
    }),
    prisma.billingEvent.create({
      data: { companyId, message: "Promo discount revoked. The company is back on standard plan pricing." },
    }),
  ]);
  const updated = await prisma.company.findUnique({ where: { id: companyId } });
  if (updated) {
    await recordSubscriptionEvent({
      companyId,
      type: "UPGRADED",
      oldPlan: updated.plan,
      newPlan: updated.plan,
      amountCents: billedMonthlyCents(updated),
    });
  }
}

export async function revokePromoDiscounts(viewer: Viewer, promoCodeId: string) {
  assertMaster(viewer);
  const promo = await prisma.promoCode.findUnique({
    where: { id: promoCodeId },
    include: { redemptions: { where: { revokedAt: null }, select: { companyId: true } } },
  });
  if (!promo) throw new AuthError("Promo code not found.");
  for (const redemption of promo.redemptions) {
    await revokeCompanyDiscount(viewer, redemption.companyId);
  }
}

export type PromoDuration = PromoDurationType;
