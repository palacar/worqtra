import { prisma } from "@/lib/db";
import { addDateKey, zonedDateTime } from "@/lib/dates";
import { AuthError, assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { requireActiveCompany } from "@/server/scope";

export async function listCrew(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "schedule.view");
  return prisma.user.findMany({
    where: {
      companyId,
      active: true,
      role: viewer.role === "TECHNICIAN" ? undefined : { in: ["TECHNICIAN", "MANAGER", "ADMIN"] },
      ...(viewer.role === "TECHNICIAN" ? { id: viewer.userId } : {}),
    },
    orderBy: { name: "asc" },
  });
}

export async function listVisits(viewer: Viewer, fromKey: string, toKey: string, technicianId?: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "schedule.view");
  const rangeStart = zonedDateTime(fromKey, "00:00");
  const rangeEnd = zonedDateTime(addDateKey(toKey, 1), "00:00");
  const techFilter = viewer.role === "TECHNICIAN" ? viewer.userId : technicianId || undefined;
  if (techFilter && viewer.role !== "TECHNICIAN") {
    const tech = await prisma.user.findFirst({ where: { id: techFilter, companyId } });
    if (!tech) throw new AuthError("That person is not in your company.");
  }
  return prisma.visit.findMany({
    where: {
      companyId,
      status: { not: "CANCELED" },
      startsAt: { lt: rangeEnd },
      endsAt: { gt: rangeStart },
      ...(techFilter ? { technicianId: techFilter } : {}),
    },
    include: {
      technician: true,
      job: { include: { client: true, property: true } },
    },
    orderBy: { startsAt: "asc" },
  });
}

export async function createVisit(
  viewer: Viewer,
  input: { jobId: string; technicianId: string; date: string; start: string; end: string; notes?: string },
) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "schedule.manage");
  await requireActiveCompany(companyId);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !/^\d{2}:\d{2}$/.test(input.start) || !/^\d{2}:\d{2}$/.test(input.end)) {
    throw new AuthError("Choose a date and a start and end time.");
  }
  const job = await prisma.job.findFirst({ where: { id: input.jobId, companyId } });
  if (!job || job.status === "CANCELED") throw new AuthError("Choose an open job in your company.");
  const technician = await prisma.user.findFirst({
    where: { id: input.technicianId, companyId, active: true, role: { in: ["TECHNICIAN", "MANAGER", "ADMIN"] } },
  });
  if (!technician) throw new AuthError("Choose someone on this company.");
  const startsAt = zonedDateTime(input.date, input.start);
  const endsAt = zonedDateTime(input.date, input.end);
  if (endsAt <= startsAt) throw new AuthError("The end time has to be after the start.");
  const visit = await prisma.visit.create({
    data: {
      companyId,
      jobId: job.id,
      technicianId: technician.id,
      startsAt,
      endsAt,
      notes: input.notes?.trim() || "",
    },
  });
  const nextStatus = job.status === "IN_PROGRESS" ? "IN_PROGRESS" : "SCHEDULED";
  await prisma.job.update({
    where: { id: job.id },
    data: {
      status: nextStatus,
      assignedTechnicianId: job.assignedTechnicianId ?? technician.id,
    },
  });
  return visit;
}

export async function setVisitStatus(viewer: Viewer, visitId: string, status: "COMPLETED" | "CANCELED") {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "schedule.manage");
  await requireActiveCompany(companyId);
  const visit = await prisma.visit.findFirst({ where: { id: visitId, companyId } });
  if (!visit) throw new AuthError("That visit is not in your company.");
  return prisma.visit.update({ where: { id: visitId }, data: { status } });
}
