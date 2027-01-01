import { prisma } from "@/lib/db";
import { addDateKey, zonedDateTimeIn } from "@/lib/dates";
import { assertCan, assertCompany, type Viewer } from "@/lib/guards";
import type { JobTimeRow } from "@/lib/job-time";

export async function listJobTime(viewer: Viewer, fromKey: string, toKey: string, userId?: string): Promise<JobTimeRow[]> {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "time.view");
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { timezone: true } });
  const timeZone = company?.timezone || "America/Chicago";
  const rangeStart = zonedDateTimeIn(fromKey, "00:00", timeZone);
  const rangeEnd = zonedDateTimeIn(addDateKey(toKey, 1), "00:00", timeZone);
  const entries = await prisma.fieldCheckIn.findMany({
    where: {
      companyId,
      checkInAt: { gte: rangeStart, lt: rangeEnd },
      userId: viewer.role === "TECHNICIAN" ? viewer.userId : userId || undefined,
    },
    include: { user: true, job: true, request: true },
    orderBy: { checkInAt: "desc" },
  });
  return entries.map((entry) => ({
    userId: entry.userId,
    userName: entry.user.name,
    jobId: entry.jobId,
    jobLabel: entry.job ? `${entry.job.number} · ${entry.job.title}` : entry.request ? `${entry.request.number} · ${entry.request.title}` : "Visit",
    checkInAt: entry.checkInAt,
    checkOutAt: entry.checkOutAt,
    outcome: entry.outcome,
    notes: entry.checkOutNote || entry.checkInNote,
  }));
}
