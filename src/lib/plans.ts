export type PlanId = "STARTER" | "PRO" | "TEAM";

export const PLANS: Record<
  PlanId,
  {
    name: string;
    blurb: string;
    baseCents: number;
    includedUsers: number;
    extraUserCents: number;
    envBase: string;
    envSeat: string;
  }
> = {
  STARTER: {
    name: "Starter",
    blurb: "Pipeline, estimates, and invoices for a small crew.",
    baseCents: 4900,
    includedUsers: 3,
    extraUserCents: 800,
    envBase: "STRIPE_PRICE_STARTER",
    envSeat: "STRIPE_PRICE_STARTER_SEAT",
  },
  PRO: {
    name: "Pro",
    blurb: "Scheduling, approvals, bookkeeping, and reports.",
    baseCents: 9900,
    includedUsers: 8,
    extraUserCents: 1000,
    envBase: "STRIPE_PRICE_PRO",
    envSeat: "STRIPE_PRICE_PRO_SEAT",
  },
  TEAM: {
    name: "Team",
    blurb: "Base fee plus a seat for every active user.",
    baseCents: 14900,
    includedUsers: 0,
    extraUserCents: 1200,
    envBase: "STRIPE_PRICE_TEAM_BASE",
    envSeat: "STRIPE_PRICE_TEAM_SEAT",
  },
};

export function monthlyCents(plan: PlanId, activeUsers: number) {
  const spec = PLANS[plan];
  const users = Math.max(0, activeUsers);
  if (plan === "TEAM") return spec.baseCents + users * spec.extraUserCents;
  const extra = Math.max(0, users - spec.includedUsers);
  return spec.baseCents + extra * spec.extraUserCents;
}

export function seatQuantity(plan: PlanId, activeUsers: number) {
  const spec = PLANS[plan];
  if (plan === "TEAM") return Math.max(0, activeUsers);
  return Math.max(0, activeUsers - spec.includedUsers);
}
