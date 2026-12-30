import { billedMonthlyCents, describePromo, promoEndsAt, type PromoDiscount, type PromoDuration } from "@/lib/billing";
import { monthlyCents, PLANS, type PlanId } from "@/lib/plans";

export const SIGNUP_PLANS: PlanId[] = ["STARTER", "GROWTH", "BUSINESS"];

export function parseSignupPlan(value: string | null | undefined): PlanId {
  const plan = (value ?? "").trim().toUpperCase();
  return plan === "GROWTH" || plan === "BUSINESS" ? plan : "STARTER";
}

export type SignupPromo = {
  code: string;
  percentOff: number;
  discountType?: PromoDiscount | null;
  amountOffCents?: number | null;
  durationType: PromoDuration;
  durationMonths?: number | null;
  appliesToPlan?: PlanId | null;
};

export type SignupQuote = {
  plan: PlanId;
  planName: string;
  standardCents: number;
  dueTodayCents: number;
  recurringCents: number;
  discountCents: number;
  promoMonths: number | null;
  afterPromoCents: number;
  appliesToPlan: PlanId | null;
  promo: (SignupPromo & { description: string; label: string }) | null;
};

export function signupQuote(plan: PlanId, promo?: SignupPromo | null): SignupQuote {
  const standardCents = monthlyCents(plan);
  if (!promo) {
    return {
      plan,
      planName: PLANS[plan].name,
      standardCents,
      dueTodayCents: standardCents,
      recurringCents: standardCents,
      discountCents: 0,
      promoMonths: null,
      afterPromoCents: standardCents,
      appliesToPlan: null,
      promo: null,
    };
  }
  const dueTodayCents = billedMonthlyCents({
    plan,
    promoPercentOff: promo.percentOff,
    promoDiscountType: promo.discountType,
    promoAmountOffCents: promo.amountOffCents,
    promoDurationType: promo.durationType,
    promoDurationMonths: promo.durationMonths,
    promoEndsAt: promoEndsAt(promo.durationType, promo.durationMonths),
  });
  const forever = promo.durationType === "FOREVER";
  const months = forever ? null : promo.durationType === "FIRST_MONTH" ? 1 : promo.durationMonths ?? 0;
  const recurringCents = forever ? dueTodayCents : standardCents;
  const description = describePromo(promo);
  return {
    plan,
    planName: PLANS[plan].name,
    standardCents,
    dueTodayCents,
    recurringCents,
    discountCents: Math.max(0, standardCents - dueTodayCents),
    promoMonths: months,
    afterPromoCents: standardCents,
    appliesToPlan: promo.appliesToPlan ?? null,
    promo: {
      ...promo,
      description,
      label: `Promo ${promo.code} (${description})`,
    },
  };
}

export function stripeCheckoutReady(plan: PlanId) {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env[PLANS[plan].envPrice]);
}

export const CARD_CHECKOUT_PENDING =
  "Card checkout is being connected. You can create a workspace now with a 100% off promo code, or try again once card payments are live.";
