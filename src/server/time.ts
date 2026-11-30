import { prisma } from "@/lib/db";
import { addDateKey, dateKeyToNoonUtc, zonedDateTime } from "@/lib/dates";
import { AuthError, assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { requireActiveCompany, requireJob } from "@/server/scope";

export async function listTimeEntries(viewer: Viewer, fromKey: string, toKey: string, userId?: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "time.view");
  const rangeStart = zonedDateTime(fromKey, "00:00");
  const rangeEnd = zonedDateTime(addDateKey(toKey, 1), "00:00");
  return prisma.timeEntry.findMany({
    where: {
      companyId,
      clockIn: { gte: rangeStart, lt: rangeEnd },
      userId: viewer.role === "TECHNICIAN" ? viewer.userId : userId || undefined,
    },
    include: { user: true, job: true, approvedBy: true },
    orderBy: { clockIn: "desc" },
  });
}

export async function openTimeEntry(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  return prisma.timeEntry.findFirst({
    where: { companyId, userId: viewer.userId, status: "OPEN" },
    include: { job: true },
  });
}

export async function clockIn(viewer: Viewer, jobId?: string | null) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "time.view");
  await requireActiveCompany(companyId);
  const open = await openTimeEntry(viewer);
  if (open) throw new AuthError("You are already clocked in. Clock out before starting another entry.");
  if (jobId) await requireJob(viewer, jobId);
  return prisma.timeEntry.create({
    data: { companyId, userId: viewer.userId, jobId: jobId || null, clockIn: new Date(), status: "OPEN" },
  });
}

export async function clockOut(viewer: Viewer, notes?: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "time.view");
  await requireActiveCompany(companyId);
  const open = await openTimeEntry(viewer);
  if (!open) throw new AuthError("You are not clocked in.");
  return prisma.timeEntry.update({
    where: { id: open.id },
    data: { clockOut: new Date(), notes: notes?.trim() || open.notes, status: "SUBMITTED" },
  });
}

export async function reviewTimeEntry(viewer: Viewer, id: string, decision: "APPROVED" | "REJECTED", reviewNote = "") {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "time.approve");
  await requireActiveCompany(companyId);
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
