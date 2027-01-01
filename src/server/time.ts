import { prisma } from "@/lib/db";
import { addDateKey, dateKeyToNoonUtc, zonedDateTimeIn } from "@/lib/dates";
import { parseClockLocation, type ClockLocationInput } from "@/lib/clock-location";
import { AuthError, ForbiddenError, assertCan, assertCompany, canEditTimesheets, type Viewer } from "@/lib/guards";
import { requireActiveCompany, requireJob } from "@/server/scope";

function assertTimesheetEditor(viewer: Viewer) {
  if (!canEditTimesheets(viewer)) throw new ForbiddenError("You cannot edit or delete timesheets.");
}

export async function listTimeEntries(viewer: Viewer, fromKey: string, toKey: string, userId?: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "time.view");
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { timezone: true } });
  const timeZone = company?.timezone || "America/Chicago";
  const rangeStart = zonedDateTimeIn(fromKey, "00:00", timeZone);
  const rangeEnd = zonedDateTimeIn(addDateKey(toKey, 1), "00:00", timeZone);
  return prisma.timeEntry.findMany({
    where: {
      companyId,
      clockIn: { gte: rangeStart, lt: rangeEnd },
      userId: viewer.role === "TECHNICIAN" ? viewer.userId : userId || undefined,
    },
    include: { user: true, job: { include: { property: true } }, approvedBy: true, audits: { include: { actor: { select: { name: true } } }, orderBy: { createdAt: "desc" } } },
    orderBy: { clockIn: "desc" },
  }).then((entries) =>
    viewer.role === "TECHNICIAN"
      ? entries.map((entry) => ({ ...entry, user: { ...entry.user, hourlyCostCents: 0 } }))
      : entries,
  );
}

export async function updateTimeEntry(
  viewer: Viewer,
  id: string,
  input: { clockIn?: Date; clockOut?: Date | null; jobId?: string | null; notes?: string; reason?: string },
) {
  assertTimesheetEditor(viewer);
  const companyId = assertCompany(viewer);
  await requireActiveCompany(companyId, viewer);
  const entry = await prisma.timeEntry.findFirst({ where: { id, companyId } });
  if (!entry) throw new AuthError("That time entry is not in your company.");
  if (input.jobId) await requireJob(viewer, input.jobId);
  const clockIn = input.clockIn ?? entry.clockIn;
  const clockOut = input.clockOut === undefined ? entry.clockOut : input.clockOut;
  if (clockOut && clockOut <= clockIn) throw new AuthError("The end time has to be after the start.");
  const updated = await prisma.timeEntry.update({
    where: { id },
    data: {
      clockIn,
      clockOut,
      jobId: input.jobId === undefined ? entry.jobId : input.jobId,
      notes: input.notes === undefined ? entry.notes : input.notes.trim(),
      status: clockOut ? (entry.status === "OPEN" ? "SUBMITTED" : entry.status) : "OPEN",
    },
  });
  await prisma.timeEntryAudit.create({
    data: {
      companyId,
      timeEntryId: entry.id,
      actorUserId: viewer.userId,
      action: "EDIT",
      reason: input.reason?.trim() || "",
      before: {
        clockIn: entry.clockIn.toISOString(),
        clockOut: entry.clockOut?.toISOString() ?? null,
        jobId: entry.jobId,
        notes: entry.notes,
        status: entry.status,
      },
      after: {
        clockIn: updated.clockIn.toISOString(),
        clockOut: updated.clockOut?.toISOString() ?? null,
        jobId: updated.jobId,
        notes: updated.notes,
        status: updated.status,
      },
    },
  });
  return updated;
}

export async function deleteTimeEntry(viewer: Viewer, id: string, reason?: string) {
  assertTimesheetEditor(viewer);
  const companyId = assertCompany(viewer);
  await requireActiveCompany(companyId, viewer);
  const entry = await prisma.timeEntry.findFirst({ where: { id, companyId } });
  if (!entry) throw new AuthError("That time entry is not in your company.");
  await prisma.timeEntryAudit.create({
    data: {
      companyId,
      timeEntryId: entry.id,
      actorUserId: viewer.userId,
      action: "DELETE",
      reason: reason?.trim() || "",
      before: {
        clockIn: entry.clockIn.toISOString(),
        clockOut: entry.clockOut?.toISOString() ?? null,
        jobId: entry.jobId,
        notes: entry.notes,
        status: entry.status,
      },
    },
  });
  await prisma.timeEntry.delete({ where: { id } });
}

export async function openTimeEntry(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  return prisma.timeEntry.findFirst({
    where: { companyId, userId: viewer.userId, status: "OPEN" },
    include: { job: true },
  });
}

async function resolvePunchLocation(companyId: string, input?: ClockLocationInput | null) {
  const location = parseClockLocation(input);
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { requireClockLocation: true } });
  if (location.unavailable && company?.requireClockLocation !== false) {
    throw new AuthError("Location is required to clock in or out. Enable Location for this browser or home-screen app, then retry.");
  }
  return location;
}

export async function clockIn(viewer: Viewer, jobId?: string | null, locationInput?: ClockLocationInput | null) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "time.view");
  await requireActiveCompany(companyId, viewer);
  const open = await openTimeEntry(viewer);
  if (open) throw new AuthError("You are already clocked in. Clock out before starting another entry.");
  if (jobId) await requireJob(viewer, jobId);
  const location = await resolvePunchLocation(companyId, locationInput);
  return prisma.timeEntry.create({
    data: {
      companyId,
      userId: viewer.userId,
      jobId: jobId || null,
      clockIn: new Date(),
      status: "OPEN",
      clockInLat: location.lat,
      clockInLng: location.lng,
      clockInAccuracy: location.accuracy,
      clockInCapturedAt: location.capturedAt,
      clockInLocationUnavailable: location.unavailable,
      clockInLocationReason: location.reason,
    },
  });
}

export async function clockOut(viewer: Viewer, notes?: string, locationInput?: ClockLocationInput | null) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "time.view");
  await requireActiveCompany(companyId, viewer);
  const open = await openTimeEntry(viewer);
  if (!open) throw new AuthError("You are not clocked in.");
  const location = await resolvePunchLocation(companyId, locationInput);
  return prisma.timeEntry.update({
    where: { id: open.id },
    data: {
      clockOut: new Date(),
      notes: notes?.trim() || open.notes,
      status: "SUBMITTED",
      clockOutLat: location.lat,
      clockOutLng: location.lng,
      clockOutAccuracy: location.accuracy,
      clockOutCapturedAt: location.capturedAt,
      clockOutLocationUnavailable: location.unavailable,
      clockOutLocationReason: location.reason,
    },
  });
}

export async function reviewTimeEntry(viewer: Viewer, id: string, decision: "APPROVED" | "REJECTED", reviewNote = "") {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "time.approve");
  await requireActiveCompany(companyId, viewer);
  const entry = await prisma.timeEntry.findFirst({ where: { id, companyId } });
  if (!entry) throw new AuthError("That time entry is not in your company.");
  if (entry.status !== "SUBMITTED") throw new AuthError("Only submitted time can be reviewed.");
  if (!entry.clockOut) throw new AuthError("This entry is still open.");
  return prisma.timeEntry.update({
    where: { id },
    data: {
      status: decision,
      reviewNote: reviewNote.trim(),
      approvedById: viewer.userId,
      approvedAt: new Date(),
    },
  });
}

export async function assignableJobs(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  if (viewer.role === "TECHNICIAN") {
    return prisma.job.findMany({
      where: {
        companyId,
        status: { not: "CANCELED" },
        OR: [
          { assignedTechnicianId: viewer.userId },
          { visits: { some: { technicianId: viewer.userId } } },
        ],
      },
      orderBy: { title: "asc" },
    });
  }
  return prisma.job.findMany({
    where: { companyId, status: { notIn: ["CANCELED", "COMPLETED"] } },
    orderBy: { title: "asc" },
  });
}

export { dateKeyToNoonUtc };
