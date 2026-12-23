import { money } from "@/lib/format";
import { monthlyCents, type PlanId } from "@/lib/plans";

export type PromoDuration = "FIRST_MONTH" | "REPEATING" | "FOREVER";

export type BillingSnapshot = {
  plan: PlanId;
  comped?: boolean | null;
  promoPercentOff?: number | null;
  promoDurationType?: PromoDuration | null;
  promoDurationMonths?: number | null;
  promoEndsAt?: Date | string | null;
  promoRevokedAt?: Date | string | null;
};

export function normalizePromoCode(code: string) {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

export function promoIsActive(company: BillingSnapshot, now = new Date()) {
  if (!company.promoPercentOff || company.promoRevokedAt) return false;
  if (!company.promoEndsAt) return true;
  return new Date(company.promoEndsAt).getTime() > now.getTime();
}

export function billedMonthlyCents(company: BillingSnapshot, now = new Date()) {
  if (company.comped) return 0;
  const base = monthlyCents(company.plan);
  if (!promoIsActive(company, now) || !company.promoPercentOff) return base;
  return Math.round((base * (100 - company.promoPercentOff)) / 100);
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
  durationType: PromoDuration;
  durationMonths?: number | null;
  plan?: PlanId;
}) {
  if (input.percentOff === 100 && input.durationType === "FOREVER") {
    return "$0.00/mo forever";
  }
  if (input.durationType === "FIRST_MONTH") {
    return `${input.percentOff}% off first month`;
  }
  if (input.durationType === "REPEATING") {
    const months = input.durationMonths ?? 0;
    return `${input.percentOff}% off for ${months} month${months === 1 ? "" : "s"}`;
  }
  if (input.percentOff === 100) return "100% off forever";
  return `${input.percentOff}% off forever`;
}

export function billingLabel(company: BillingSnapshot, now = new Date()) {
  if (company.comped) return "Comped · $0/mo";
  if (promoIsActive(company, now) && company.promoPercentOff) {
    return describePromo({
      percentOff: company.promoPercentOff,
      durationType: company.promoDurationType ?? "FOREVER",
      durationMonths: company.promoDurationMonths,
    });
  }
  return `${money(monthlyCents(company.plan))}/mo`;
}
