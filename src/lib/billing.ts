import { money } from "@/lib/format";
import { monthlyCents, PLANS, type PlanId } from "@/lib/plans";

export type PromoDuration = "FIRST_MONTH" | "REPEATING" | "FOREVER";
export type PromoDiscount = "PERCENT" | "FIXED" | "FREE";

export type BillingSnapshot = {
  plan: PlanId;
  comped?: boolean | null;
  promoPercentOff?: number | null;
  promoDiscountType?: PromoDiscount | null;
  promoAmountOffCents?: number | null;
  promoDurationType?: PromoDuration | null;
  promoDurationMonths?: number | null;
  promoEndsAt?: Date | string | null;
  promoRevokedAt?: Date | string | null;
};

export function normalizePromoCode(code: string) {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

export function promoDiscountType(company: BillingSnapshot): PromoDiscount {
  if (company.promoDiscountType) return company.promoDiscountType;
  if (company.promoPercentOff === 100) return "FREE";
  return "PERCENT";
}

export function promoIsActive(company: BillingSnapshot, now = new Date()) {
  if (company.promoRevokedAt) return false;
  const type = promoDiscountType(company);
  const hasDiscount =
    type === "FREE" ||
    (type === "FIXED" && (company.promoAmountOffCents ?? 0) > 0) ||
    (type === "PERCENT" && Boolean(company.promoPercentOff));
  if (!hasDiscount) return false;
  if (!company.promoEndsAt) return true;
  return new Date(company.promoEndsAt).getTime() > now.getTime();
}

export function discountedCents(plan: PlanId, promo: BillingSnapshot) {
  const base = monthlyCents(plan);
  const type = promoDiscountType(promo);
  if (type === "FREE") return 0;
  if (type === "FIXED") return Math.max(0, base - (promo.promoAmountOffCents ?? 0));
  const percent = promo.promoPercentOff ?? 0;
  return Math.round((base * (100 - percent)) / 100);
}

export function billedMonthlyCents(company: BillingSnapshot, now = new Date()) {
  if (company.comped) return 0;
  const base = monthlyCents(company.plan);
  if (!promoIsActive(company, now)) return base;
  return discountedCents(company.plan, company);
}

export function skipsPayment(company: BillingSnapshot, now = new Date()) {
  return billedMonthlyCents(company, now) === 0;
}

export function promoEndsAt(durationType: PromoDuration, durationMonths: number | null | undefined, from = new Date()) {
  if (durationType === "FOREVER") return null;
  const months = durationType === "FIRST_MONTH" ? 1 : durationMonths ?? 0;
  const end = new Date(from);
  end.setUTCMonth(end.getUTCMonth() + months);
  return end;
}

export function describePromo(input: {
  percentOff: number;
  discountType?: PromoDiscount | null;
  amountOffCents?: number | null;
  durationType: PromoDuration;
  durationMonths?: number | null;
  appliesToPlan?: PlanId | null;
  plan?: PlanId;
}) {
  const type = input.discountType ?? (input.percentOff === 100 ? "FREE" : "PERCENT");
  const amount =
    type === "FREE" ? "$0.00" : type === "FIXED" ? `${money(input.amountOffCents ?? 0)} off` : `${input.percentOff}% off`;
  const duration =
    input.durationType === "FOREVER"
      ? "forever"
      : input.durationType === "FIRST_MONTH"
        ? "first month"
        : `for ${input.durationMonths ?? 0} month${(input.durationMonths ?? 0) === 1 ? "" : "s"}`;
  const plan = input.appliesToPlan ? ` · ${PLANS[input.appliesToPlan].name} only` : "";
  if ((type === "FREE" || input.percentOff === 100) && input.durationType === "FOREVER") return `$0.00/mo forever${plan}`;
  if (input.percentOff === 100 && type === "PERCENT") {
    if (input.durationType === "FIRST_MONTH") return `100% off first month${plan}`;
    if (input.durationType === "REPEATING") {
      const months = input.durationMonths ?? 0;
      return `100% off for ${months} month${months === 1 ? "" : "s"}${plan}`;
    }
  }
  return `${amount} ${duration}${plan}`;
}

export function billingLabel(company: BillingSnapshot, now = new Date()) {
  if (company.comped) return "Comped · $0/mo";
  if (promoIsActive(company, now)) {
    const label = describePromo({
      percentOff: company.promoPercentOff ?? 0,
      discountType: company.promoDiscountType,
      amountOffCents: company.promoAmountOffCents,
      durationType: company.promoDurationType ?? "FOREVER",
      durationMonths: company.promoDurationMonths,
    });
    if (company.promoEndsAt) {
      const end = new Date(company.promoEndsAt);
      return `${label} · ends ${end.toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", year: "numeric" })}`;
    }
    return label;
  }
  return `${money(monthlyCents(company.plan))}/mo`;
}
