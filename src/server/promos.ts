import { z } from "zod";
import type { Plan, PromoDurationType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { billedMonthlyCents, describePromo, normalizePromoCode, promoEndsAt } from "@/lib/billing";
import { AuthError, assertCan, type Viewer } from "@/lib/guards";
import { monthlyCents, type PlanId } from "@/lib/plans";
import { ensureStripeCoupon } from "@/lib/stripe";

function assertMaster(viewer: Viewer) {
  assertCan(viewer, "tenants.manage");
  if (viewer.role !== "MASTER") throw new AuthError("Only the platform master can do that.");
}

const createSchema = z.object({
  code: z.string().trim().min(3).max(40),
  percentOff: z.number().int().min(1).max(100),
  durationType: z.enum(["FIRST_MONTH", "REPEATING", "FOREVER"]),
  durationMonths: z.number().int().min(1).max(36).optional().nullable(),
  maxRedemptions: z.number().int().min(1).max(100000).optional().nullable(),
  expiresAt: z.string().optional().nullable(),
});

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
  const data = createSchema.parse(input);
  const code = normalizePromoCode(data.code);
  if (!/^[A-Z0-9_-]+$/.test(code)) throw new AuthError("Use letters, numbers, hyphens, or underscores for the promo code.");
  if (data.durationType === "REPEATING" && !data.durationMonths) {
    throw new AuthError("Repeating promo codes need a duration in months.");
  }
  const existing = await prisma.promoCode.findUnique({ where: { code } });
  if (existing) throw new AuthError("That promo code already exists.");
  const expiresAt = data.expiresAt ? new Date(data.expiresAt) : null;
  if (expiresAt && Number.isNaN(expiresAt.getTime())) throw new AuthError("Enter a valid expiration date.");
  const created = await prisma.promoCode.create({
    data: {
      code,
      percentOff: data.percentOff,
      durationType: data.durationType,
      durationMonths: data.durationType === "REPEATING" ? data.durationMonths : data.durationType === "FIRST_MONTH" ? 1 : null,
      maxRedemptions: data.maxRedemptions ?? null,
      expiresAt,
    },
  });
  const stripeCouponId = await ensureStripeCoupon(created);
  if (stripeCouponId) {
    return prisma.promoCode.update({ where: { id: created.id }, data: { stripeCouponId } });
  }
  return created;
}

export async function revokePromoCode(viewer: Viewer, id: string) {
  assertMaster(viewer);
  const code = await prisma.promoCode.findUnique({ where: { id } });
  if (!code) throw new AuthError("Promo code not found.");
  if (code.revokedAt) return code;
  return prisma.promoCode.update({ where: { id }, data: { revokedAt: new Date() } });
}

export async function validatePromoCode(rawCode: string, plan: PlanId = "STARTER") {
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
  const preview = {
    plan,
    promoPercentOff: promo.percentOff,
    promoDurationType: promo.durationType,
    promoDurationMonths: promo.durationMonths,
    promoEndsAt: promoEndsAt(promo.durationType, promo.durationMonths),
  };
  return {
    id: promo.id,
    code: promo.code,
    percentOff: promo.percentOff,
    durationType: promo.durationType,
    durationMonths: promo.durationMonths,
    description: describePromo(promo),
    monthlyCents: billedMonthlyCents(preview),
    standardCents: monthlyCents(plan),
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
        promoDurationType: promo.durationType,
        promoDurationMonths: promo.durationMonths,
        promoEndsAt: endsAt,
        promoRevokedAt: null,
      },
    }),
  ]);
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
