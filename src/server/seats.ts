import { prisma } from "@/lib/db";
import { AuthError } from "@/lib/guards";
import { PLANS, seatLimit, staffSeatWhere, type PlanId } from "@/lib/plans";

export async function countStaffSeats(companyId: string) {
  return prisma.user.count({ where: staffSeatWhere(companyId) });
}

export async function assertSeatAvailable(companyId: string) {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { plan: true } });
  if (!company) throw new AuthError("Company not found.");
  const used = await countStaffSeats(companyId);
  const limit = seatLimit(company.plan as PlanId);
  if (used >= limit) {
    throw new AuthError(`${PLANS[company.plan as PlanId].name} includes up to ${limit} staff users. Clients never count as users.`);
  }
}

export async function assertPlanFitsStaff(companyId: string, plan: PlanId) {
  const used = await countStaffSeats(companyId);
  const limit = seatLimit(plan);
  if (used > limit) {
    throw new AuthError(`${PLANS[plan].name} allows up to ${limit} staff users. This company has ${used}.`);
  }
}
