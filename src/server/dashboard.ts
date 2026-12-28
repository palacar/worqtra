import { prisma } from "@/lib/db";
import { invoiceDisplayStatus } from "@/lib/billing-math";
import { addDateKey, todayKey, zonedDateTime } from "@/lib/dates";
import { hoursBetween } from "@/lib/format";
import { assertCompany, type Viewer } from "@/lib/guards";
import { billedMonthlyCents } from "@/lib/billing";

export async function getDashboard(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  const today = todayKey();
  const dayStart = zonedDateTime(today, "00:00");
  const dayEnd = zonedDateTime(addDateKey(today, 1), "00:00");
  const weekStart = zonedDateTime(addDateKey(today, -6), "00:00");
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  const [visits, openClock, invoices, estimates, pendingTime, pendingExpenses, weekEntries, openRequests, openEstimates, openJobs] = await Promise.all([
    prisma.visit.findMany({
      where: {
        companyId,
        status: { not: "CANCELED" },
        startsAt: { gte: dayStart, lt: dayEnd },
        ...(viewer.role === "TECHNICIAN" ? { technicianId: viewer.userId } : {}),
      },
      include: {
        job: { include: { client: true, property: true, workOpportunity: { select: { id: true } } } },
        request: { include: { client: true, property: true } },
        technician: { select: { name: true } },
      },
      orderBy: { startsAt: "asc" },
    }),
    prisma.timeEntry.findFirst({
      where: { companyId, userId: viewer.userId, status: "OPEN" },
      include: { job: true },
    }),
    prisma.invoice.findMany({ where: { companyId, status: { notIn: ["VOID", "DRAFT"] } }, include: { client: true } }),
    prisma.estimate.findMany({
      where: { companyId, status: { in: ["SENT", "VIEWED", "CHANGES_REQUESTED"] } },
      include: { client: true },
      orderBy: { sentAt: "desc" },
      take: 5,
    }),
    prisma.timeEntry.count({
      where: viewer.role === "TECHNICIAN" ? { companyId, userId: viewer.userId, status: "SUBMITTED" } : { companyId, status: "SUBMITTED" },
    }),
    prisma.expense.count({
      where: viewer.role === "TECHNICIAN" ? { companyId, userId: viewer.userId, status: "SUBMITTED" } : { companyId, status: "SUBMITTED" },
    }),
    prisma.timeEntry.findMany({
      where: {
        companyId,
        clockIn: { gte: weekStart },
        clockOut: { not: null },
        ...(viewer.role === "TECHNICIAN" ? { userId: viewer.userId } : {}),
      },
      include: { user: true },
    }),
    prisma.request.count({ where: { companyId, status: { in: ["NEW", "ASSESSED", "QUOTED"] } } }),
    prisma.estimate.count({ where: { companyId, status: { in: ["DRAFT", "SENT", "VIEWED", "CHANGES_REQUESTED"] } } }),
    prisma.job.count({ where: { companyId, status: { in: ["UNSCHEDULED", "SCHEDULED", "IN_PROGRESS"] } } }),
  ]);

  const openInvoices = invoices.filter((invoice) => invoice.balanceCents > 0);
  const overdue = openInvoices.filter((invoice) => invoiceDisplayStatus(invoice) === "OVERDUE");
  const weekHours = weekEntries
    .filter((entry) => entry.status !== "REJECTED")
    .reduce((sum, entry) => sum + hoursBetween(entry.clockIn, entry.clockOut!), 0);
  const myJobs = viewer.role === "TECHNICIAN"
    ? await prisma.job.findMany({
        where: {
          companyId,
          status: { not: "CANCELED" },
          OR: [{ assignedTechnicianId: viewer.userId }, { visits: { some: { technicianId: viewer.userId } } }],
        },
        include: { client: true, property: true, workOpportunity: { select: { id: true } } },
        orderBy: { updatedAt: "desc" },
        take: 8,
      })
    : [];

  return {
    company,
    subscriptionMonthly: company ? billedMonthlyCents(company) : 0,
    visits,
    openClock,
    weekHours,
    myJobs,
    pendingTime,
    pendingExpenses,
    estimates,
    overdue: overdue.slice(0, 5),
    metrics: {
      outstandingCents: openInvoices.reduce((sum, invoice) => sum + invoice.balanceCents, 0),
      overdueCount: overdue.length,
      estimatesWaiting: estimates.length,
      visitsToday: visits.length,
      weekHours,
      pendingApprovals: pendingTime + pendingExpenses,
      openRequests,
      openEstimates,
      openJobs,
      openInvoices: openInvoices.length,
    },
  };
}
