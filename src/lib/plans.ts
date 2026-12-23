export type PlanId = "STARTER" | "GROWTH" | "BUSINESS";

export const STAFF_ROLES = ["ADMIN", "MANAGER", "TECHNICIAN"] as const;

export const PLANS: Record<
  PlanId,
  {
    name: string;
    blurb: string;
    baseCents: number;
    maxUsers: number;
    envPrice: string;
  }
> = {
  STARTER: {
    name: "Starter",
    blurb: "Every feature for up to 5 staff users.",
    baseCents: 4999,
    maxUsers: 5,
    envPrice: "STRIPE_PRICE_STARTER",
  },
  GROWTH: {
    name: "Growth",
    blurb: "Every feature for 6 to 10 staff users.",
    baseCents: 8999,
    maxUsers: 10,
    envPrice: "STRIPE_PRICE_GROWTH",
  },
  BUSINESS: {
    name: "Business",
    blurb: "Every feature for 11 to 20 staff users.",
    baseCents: 12499,
    maxUsers: 20,
    envPrice: "STRIPE_PRICE_BUSINESS",
  },
};

export function monthlyCents(plan: PlanId) {
  return PLANS[plan].baseCents;
}

export function seatLimit(plan: PlanId) {
  return PLANS[plan].maxUsers;
}

export function staffSeatWhere(companyId: string) {
  return {
    companyId,
    active: true,
    role: { in: [...STAFF_ROLES] },
  };
}
