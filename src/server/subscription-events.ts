import type { Plan, SubscriptionEventType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { billedMonthlyCents } from "@/lib/billing";
import { PLANS, type PlanId } from "@/lib/plans";

const PLAN_RANK: Record<PlanId, number> = { STARTER: 1, GROWTH: 2, BUSINESS: 3 };

export async function recordSubscriptionEvent(input: {
  companyId: string;
  type: SubscriptionEventType;
  oldPlan?: Plan | null;
  newPlan?: Plan | null;
  amountCents?: number;
  at?: Date;
}) {
  await prisma.subscriptionEvent.create({
    data: {
      companyId: input.companyId,
      type: input.type,
      oldPlan: input.oldPlan ?? null,
      newPlan: input.newPlan ?? null,
      amountCents: input.amountCents ?? 0,
      at: input.at ?? new Date(),
    },
  });
}

export async function recordPlanChange(companyId: string, oldPlan: Plan, newPlan: Plan) {
  if (oldPlan === newPlan) return;
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) return;
  const type = PLAN_RANK[newPlan as PlanId] > PLAN_RANK[oldPlan as PlanId] ? "UPGRADED" : "DOWNGRADED";
  await recordSubscriptionEvent({
    companyId,
    type,
    oldPlan,
    newPlan,
    amountCents: billedMonthlyCents({ ...company, plan: newPlan as PlanId }),
  });
}

export async function recordCompanyCreated(companyId: string) {
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) return;
  await recordSubscriptionEvent({
    companyId,
    type: company.comped ? "COMPED" : "CREATED",
    newPlan: company.plan,
    amountCents: company.comped ? 0 : billedMonthlyCents(company),
    at: company.createdAt,
  });
}

export function planPriceLabel(plan: PlanId) {
  return PLANS[plan].name;
}
