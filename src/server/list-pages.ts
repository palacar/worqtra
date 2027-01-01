import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { dateKeyEndExclusive, dateKeyFromUtcNoon, dateKeyStart, todayKey } from "@/lib/dates";
import { assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { LIST_PAGE_SIZE, dateRangeFor, type ListQuery } from "@/lib/list-query";
import { estimateDisplayStatus, invoiceDisplayStatus } from "@/lib/billing-math";
import { quoteFilterStatus } from "@/lib/quote-overview";

function skipTake(query: ListQuery) {
  return { skip: (query.page - 1) * LIST_PAGE_SIZE, take: LIST_PAGE_SIZE };
}

function createdRange(query: ListQuery): Prisma.DateTimeFilter | undefined {
  const range = dateRangeFor(query);
  if (!range) return undefined;
  return { gte: dateKeyStart(range.from), lt: dateKeyEndExclusive(range.to) };
}

function noonRange(query: ListQuery): Prisma.DateTimeFilter | undefined {
  const range = dateRangeFor(query);
  if (!range) return undefined;
  return { gte: new Date(`${range.from}T00:00:00.000Z`), lte: new Date(`${range.to}T23:59:59.999Z`) };
}

export async function listRequestsPage(viewer: Viewer, query: ListQuery) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "pipeline.view");
  const where: Prisma.RequestWhereInput = {
    companyId,
    ...(query.status !== "ALL" ? { status: query.status as Prisma.EnumRequestStatusFilter["equals"] } : {}),
    ...(createdRange(query) ? { createdAt: createdRange(query) } : {}),
    ...(query.q
      ? {
          OR: [
            { title: { contains: query.q, mode: "insensitive" } },
            { number: { contains: query.q, mode: "insensitive" } },
            { description: { contains: query.q, mode: "insensitive" } },
            { contactPhone: { contains: query.q, mode: "insensitive" } },
            { contactEmail: { contains: query.q, mode: "insensitive" } },
            { client: { name: { contains: query.q, mode: "insensitive" } } },
            { client: { phone: { contains: query.q, mode: "insensitive" } } },
            { client: { email: { contains: query.q, mode: "insensitive" } } },
            { property: { line1: { contains: query.q, mode: "insensitive" } } },
            { property: { city: { contains: query.q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const orderBy: Prisma.RequestOrderByWithRelationInput =
    query.sort === "client"
      ? { client: { name: query.dir } }
      : query.sort === "title"
        ? { title: query.dir }
        : query.sort === "status"
          ? { status: query.dir }
          : { createdAt: query.dir };
  const [total, rows] = await Promise.all([
    prisma.request.count({ where }),
    prisma.request.findMany({
      where,
      include: { client: true, property: true },
      orderBy,
      ...skipTake(query),
    }),
  ]);
  return { total, rows };
}

function quoteStatusWhere(status: string): Prisma.EstimateWhereInput | undefined {
  if (!status || status === "ALL") return undefined;
  const today = todayKey();
  const expired = {
    status: { in: ["SENT", "VIEWED", "CHANGES_REQUESTED"] },
    expiryDate: { lt: new Date(`${today}T00:00:00.000Z`) },
  } satisfies Prisma.EstimateWhereInput;
  if (status === "AWAITING") {
    return {
      OR: [
        { status: { in: ["SENT", "VIEWED"] }, NOT: expired },
        expired,
      ],
    };
  }
  if (status === "CHANGES_REQUESTED") return { status: "CHANGES_REQUESTED", NOT: expired };
  if (status === "APPROVED") return { status: { in: ["APPROVED", "CONVERTED"] } };
  if (status === "DRAFT" || status === "DECLINED") return { status };
  return undefined;
}

export async function listEstimatesPage(viewer: Viewer, query: ListQuery) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "estimates.view");
  const where: Prisma.EstimateWhereInput = {
    companyId,
    ...(quoteStatusWhere(query.status) ?? {}),
    ...(noonRange(query) ? { issueDate: noonRange(query) } : {}),
    ...(query.q
      ? {
          OR: [
            { number: { contains: query.q, mode: "insensitive" } },
            { title: { contains: query.q, mode: "insensitive" } },
            { client: { name: { contains: query.q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const orderBy: Prisma.EstimateOrderByWithRelationInput =
    query.sort === "client"
      ? { client: { name: query.dir } }
      : query.sort === "title"
        ? { title: query.dir }
        : query.sort === "status"
          ? { status: query.dir }
          : query.sort === "number"
            ? { number: query.dir }
            : query.sort === "total"
              ? { totalCents: query.dir }
              : query.sort === "date"
                ? { issueDate: query.dir }
                : { createdAt: query.dir };
  const [total, rows] = await Promise.all([
    prisma.estimate.count({ where }),
    prisma.estimate.findMany({
      where,
      include: {
        client: true,
        company: true,
        quoteMessages: { where: { authorRole: "CLIENT", officeReadAt: null }, select: { id: true } },
      },
      orderBy,
      ...skipTake(query),
    }),
  ]);
  return { total, rows };
}

function jobLateWhere(now = new Date()): Prisma.JobWhereInput {
  return {
    status: { in: ["SCHEDULED", "IN_PROGRESS"] },
    visits: { some: { status: { not: "CANCELED" }, startsAt: { lt: now } } },
  };
}

export async function listJobsPage(viewer: Viewer, query: ListQuery) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "jobs.view");
  const technician = viewer.role === "TECHNICIAN";
  const statusWhere: Prisma.JobWhereInput =
    query.status === "LATE"
      ? jobLateWhere()
      : query.status === "SCHEDULED"
        ? { status: "SCHEDULED", NOT: jobLateWhere() }
        : query.status !== "ALL"
          ? { status: query.status as Prisma.EnumJobStatusFilter["equals"] }
          : {};
  const where: Prisma.JobWhereInput = {
    companyId,
    ...statusWhere,
    ...(createdRange(query) ? { createdAt: createdRange(query) } : {}),
    ...(technician
      ? {
          OR: [
            { assignedTechnicianId: viewer.userId },
            { visits: { some: { technicianId: viewer.userId } } },
            { timeEntries: { some: { userId: viewer.userId } } },
          ],
        }
      : {}),
    ...(query.q
      ? {
          AND: [
            {
              OR: [
                { number: { contains: query.q, mode: "insensitive" } },
                { title: { contains: query.q, mode: "insensitive" } },
                { client: { name: { contains: query.q, mode: "insensitive" } } },
                { property: { line1: { contains: query.q, mode: "insensitive" } } },
              ],
            },
          ],
        }
      : {}),
  };
  const orderBy: Prisma.JobOrderByWithRelationInput =
    query.sort === "client"
      ? { client: { name: query.dir } }
      : query.sort === "title"
        ? { title: query.dir }
        : query.sort === "status"
          ? { status: query.dir }
          : query.sort === "number"
            ? { number: query.dir }
            : { createdAt: query.dir };
  const [total, rows] = await Promise.all([
    prisma.job.count({ where }),
    prisma.job.findMany({
      where,
      include: {
        client: true,
        property: true,
        assignedTechnician: { select: { name: true } },
        visits: { where: { status: { not: "CANCELED" } }, orderBy: { startsAt: "asc" } },
        workOpportunity: { select: { id: true } },
      },
      orderBy,
      ...skipTake(query),
    }),
  ]);
  return {
    total,
    rows: rows.map((job) => ({
      ...job,
      late: job.status !== "COMPLETED" && job.status !== "CANCELED" && job.visits.some((visit) => visit.startsAt < new Date()) && (job.status === "SCHEDULED" || job.status === "IN_PROGRESS"),
    })),
  };
}

function invoiceStatusWhere(status: string): Prisma.InvoiceWhereInput | undefined {
  if (!status || status === "ALL") return undefined;
  const today = new Date(`${todayKey()}T00:00:00.000Z`);
  if (status === "OVERDUE") {
    return { status: { notIn: ["DRAFT", "VOID", "PAID"] }, balanceCents: { gt: 0 }, dueDate: { lt: today } };
  }
  if (status === "PAID") return { OR: [{ status: "PAID" }, { balanceCents: { lte: 0 }, totalCents: { gt: 0 }, status: { not: "VOID" } }] };
  if (status === "DRAFT" || status === "VOID") return { status };
  if (status === "PARTIAL") return { status: "PARTIAL", dueDate: { gte: today } };
  if (status === "VIEWED") return { status: "VIEWED", dueDate: { gte: today } };
  if (status === "SENT") return { status: "SENT", dueDate: { gte: today } };
  return undefined;
}

export async function listInvoicesPage(viewer: Viewer, query: ListQuery) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "invoices.view");
  const where: Prisma.InvoiceWhereInput = {
    companyId,
    ...(invoiceStatusWhere(query.status) ?? {}),
    ...(noonRange(query) ? { dueDate: noonRange(query) } : {}),
    ...(query.q
      ? {
          OR: [
            { number: { contains: query.q, mode: "insensitive" } },
            { title: { contains: query.q, mode: "insensitive" } },
            { client: { name: { contains: query.q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const orderBy: Prisma.InvoiceOrderByWithRelationInput =
    query.sort === "client"
      ? { client: { name: query.dir } }
      : query.sort === "title"
        ? { title: query.dir }
        : query.sort === "status"
          ? { status: query.dir }
          : query.sort === "number"
            ? { number: query.dir }
            : query.sort === "total"
              ? { totalCents: query.dir }
              : { dueDate: query.dir };
  const [total, rows] = await Promise.all([
    prisma.invoice.count({ where }),
    prisma.invoice.findMany({
      where,
      include: { client: true },
      orderBy,
      ...skipTake(query),
    }),
  ]);
  return { total, rows };
}

export function quoteRowStatus(estimate: { status: Parameters<typeof estimateDisplayStatus>[0]["status"]; expiryDate: Date | null }) {
  return quoteFilterStatus(estimateDisplayStatus(estimate));
}

export function invoiceRowStatus(invoice: { status: "DRAFT" | "SENT" | "VIEWED" | "PARTIAL" | "PAID" | "VOID"; dueDate: Date; balanceCents: number; totalCents: number }) {
  return invoiceDisplayStatus(invoice);
}

export function noonKey(date: Date) {
  return dateKeyFromUtcNoon(date);
}
