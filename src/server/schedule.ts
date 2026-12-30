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
  const full = await prisma.job.findUnique({ where: { id: job.id }, include: { property: true } });
  const { notifyTechnicianAssignment, queueVisitReminders, maybeAutoSendClientNotice } = await import("@/server/appointment-notices");
  if (technician?.id) {
    await notifyTechnicianAssignment({
      companyId,
      technicianId: technician.id,
      title: job.title,
      address: full?.property ? `${full.property.line1}, ${full.property.city}` : "",
      startsAt: visit.startsAt,
      href: `/jobs/${job.id}`,
      action: "assigned",
    });
  }
  await queueVisitReminders(visit.id);
  await maybeAutoSendClientNotice(visit.id, "scheduled");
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
  const { notifyTechnicianAssignment, queueVisitReminders, maybeAutoSendClientNotice } = await import("@/server/appointment-notices");
  if (technician?.id) {
    await notifyTechnicianAssignment({
      companyId,
      technicianId: technician.id,
      title: request.title,
      address: "",
      startsAt: visit.startsAt,
      href: "/schedule",
      action: "assigned",
    });
  }
  await queueVisitReminders(visit.id);
  await maybeAutoSendClientNotice(visit.id, "scheduled");
  return visit;
}

export async function removeFromCalendar(viewer: Viewer, visitId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "schedule.manage");
  await requireActiveCompany(companyId, viewer);
  const visit = await prisma.visit.findFirst({ where: { id: visitId, companyId } });
  if (!visit) throw new AuthError("That calendar entry is not in your company.");
  const updated = await prisma.visit.update({ where: { id: visit.id }, data: { status: "CANCELED" } });
  const { cancelVisitReminders, maybeAutoSendClientNotice, notifyTechnicianAssignment } = await import("@/server/appointment-notices");
  await cancelVisitReminders(visit.id);
  await maybeAutoSendClientNotice(visit.id, "canceled");
  if (visit.technicianId) {
    await notifyTechnicianAssignment({
      companyId,
      previousTechnicianId: visit.technicianId,
      title: "Visit",
      address: "",
      startsAt: visit.startsAt,
      href: "/schedule",
      action: "unassigned",
    });
  }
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
  const updated = await prisma.visit.update({ where: { id: visitId }, data: { status } });
  if (status === "CANCELED") {
    const { cancelVisitReminders, maybeAutoSendClientNotice, notifyTechnicianAssignment } = await import("@/server/appointment-notices");
    await cancelVisitReminders(visit.id);
    await maybeAutoSendClientNotice(visit.id, "canceled");
    if (visit.technicianId) {
      await notifyTechnicianAssignment({
        companyId,
        previousTechnicianId: visit.technicianId,
        title: "Visit",
        address: "",
        startsAt: visit.startsAt,
        href: "/schedule",
        action: "unassigned",
      });
    }
  }
  return updated;
}

export async function rescheduleVisit(
  viewer: Viewer,
  visitId: string,
  input: { date: string; start: string; end: string; technicianId?: string | null },
) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "schedule.manage");
  await requireActiveCompany(companyId, viewer);
  const visit = await prisma.visit.findFirst({
    where: { id: visitId, companyId, status: "SCHEDULED" },
    include: { job: { include: { property: true } }, request: true },
  });
  if (!visit) throw new AuthError("That visit is not on the calendar.");
  const technician = await resolveTechnician(companyId, input.technicianId === undefined ? visit.technicianId : input.technicianId);
  const { startsAt, endsAt } = visitWindow(input.date, input.start, input.end);
  const updated = await prisma.visit.update({
    where: { id: visit.id },
    data: { startsAt, endsAt, technicianId: technician?.id ?? null },
  });
  const { notifyTechnicianAssignment, queueVisitReminders, maybeAutoSendClientNotice } = await import("@/server/appointment-notices");
  const title = visit.job?.title ?? visit.request?.title ?? "Visit";
  const address = visit.job?.property ? `${visit.job.property.line1}, ${visit.job.property.city}` : "";
  if (visit.technicianId && visit.technicianId !== updated.technicianId) {
    await notifyTechnicianAssignment({
      companyId,
      previousTechnicianId: visit.technicianId,
      title,
      address,
      startsAt: visit.startsAt,
      href: visit.jobId ? `/jobs/${visit.jobId}` : "/schedule",
      action: "unassigned",
    });
  }
  if (updated.technicianId) {
    await notifyTechnicianAssignment({
      companyId,
      technicianId: updated.technicianId,
      title,
      address,
      startsAt: updated.startsAt,
      href: visit.jobId ? `/jobs/${visit.jobId}` : "/schedule",
      action: visit.technicianId === updated.technicianId ? "rescheduled" : "assigned",
    });
  }
  await queueVisitReminders(updated.id);
  await maybeAutoSendClientNotice(updated.id, "rescheduled");
  return updated;
}
