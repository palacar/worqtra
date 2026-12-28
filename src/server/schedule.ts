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
    ...(viewer.role === "TECHNICIAN" ? { select: { id: true, name: true, color: true } } : {}),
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
      technician: viewer.role === "TECHNICIAN" ? { select: { name: true, color: true } } : true,
      job: { include: { client: true, property: true, workOpportunity: { select: { id: true } } } },
      request: { include: { client: true, property: true } },
    },
    orderBy: { startsAt: "asc" },
  });
}

async function resolveTechnician(companyId: string, technicianId?: string | null) {
  if (!technicianId) return null;
  const technician = await prisma.user.findFirst({
    where: { id: technicianId, companyId, active: true, role: { in: ["TECHNICIAN", "MANAGER", "ADMIN"] } },
  });
  if (!technician) throw new AuthError("Choose someone on this company.");
  return technician;
}

function visitWindow(date: string, start: string, end: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) {
    throw new AuthError("Choose a date and a start and end time.");
  }
  const startsAt = zonedDateTime(date, start);
  const endsAt = zonedDateTime(date, end);
  if (endsAt <= startsAt) throw new AuthError("The end time has to be after the start.");
  return { startsAt, endsAt };
}

export async function createVisit(
  viewer: Viewer,
  input: { jobId: string; technicianId?: string | null; date: string; start: string; end: string; notes?: string },
) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "schedule.manage");
  await requireActiveCompany(companyId, viewer);
  const job = await prisma.job.findFirst({ where: { id: input.jobId, companyId } });
  if (!job || job.status === "CANCELED") throw new AuthError("Choose an open job in your company.");
  const technician = await resolveTechnician(companyId, input.technicianId);
  const { startsAt, endsAt } = visitWindow(input.date, input.start, input.end);
  const visit = await prisma.visit.create({
    data: {
      companyId,
      jobId: job.id,
      technicianId: technician?.id ?? null,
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
      assignedTechnicianId: job.assignedTechnicianId ?? technician?.id ?? null,
    },
  });
  return visit;
}

export async function scheduleRequest(
  viewer: Viewer,
  input: { requestId: string; technicianId?: string | null; date: string; start: string; end: string; notes?: string },
) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "schedule.manage");
  await requireActiveCompany(companyId, viewer);
  const request = await prisma.request.findFirst({ where: { id: input.requestId, companyId } });
  if (!request || request.status === "LOST" || request.status === "CLOSED") {
    throw new AuthError("Choose an open request in your company.");
  }
  const technician = await resolveTechnician(companyId, input.technicianId);
  const { startsAt, endsAt } = visitWindow(input.date, input.start, input.end);
  const visit = await prisma.visit.create({
    data: {
      companyId,
      requestId: request.id,
      technicianId: technician?.id ?? null,
      startsAt,
      endsAt,
      notes: input.notes?.trim() || "",
    },
  });
  await prisma.request.update({
    where: { id: request.id },
    data: { preferredDate: startsAt },
  });
  return visit;
}

export async function removeFromCalendar(viewer: Viewer, visitId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "schedule.manage");
  await requireActiveCompany(companyId, viewer);
  const visit = await prisma.visit.findFirst({ where: { id: visitId, companyId } });
  if (!visit) throw new AuthError("That calendar entry is not in your company.");
  const updated = await prisma.visit.update({ where: { id: visit.id }, data: { status: "CANCELED" } });
  if (visit.jobId) {
    const remaining = await prisma.visit.count({
      where: { companyId, jobId: visit.jobId, status: "SCHEDULED" },
    });
    const job = await prisma.job.findFirst({ where: { id: visit.jobId, companyId } });
    if (job && remaining === 0 && job.status === "SCHEDULED") {
      await prisma.job.update({ where: { id: job.id }, data: { status: "UNSCHEDULED" } });
    }
  }
  return updated;
}

export async function setVisitStatus(viewer: Viewer, visitId: string, status: "COMPLETED" | "CANCELED") {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "schedule.manage");
  await requireActiveCompany(companyId, viewer);
  const visit = await prisma.visit.findFirst({ where: { id: visitId, companyId } });
  if (!visit) throw new AuthError("That visit is not in your company.");
  return prisma.visit.update({ where: { id: visitId }, data: { status } });
}
