import type { JobStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { jobProfit, lineAmountCents } from "@/lib/billing-math";
import { hoursBetween, laborCents } from "@/lib/format";
import { accessRole, AuthError, assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { nextNumber } from "@/server/numbers";
import { requireActiveCompany, technicianSeesJob } from "@/server/scope";
import { saveDocumentFields, type DocumentFieldInput } from "@/server/document-fields";

const jobInclude = {
  company: true,
  client: true,
  property: true,
  lines: { orderBy: { sortOrder: "asc" as const } },
  estimate: { include: { lines: { orderBy: { sortOrder: "asc" as const } } } },
  invoices: { include: { payments: true } },
  visits: { include: { technician: true }, orderBy: { startsAt: "asc" as const } },
  timeEntries: { include: { user: true } },
  expenses: true,
  request: true,
  assignedTechnician: true,
  workOpportunity: { select: { id: true } },
};

export async function listJobs(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "jobs.view");
  const jobs = await prisma.job.findMany({
    where: { companyId },
    include: {
      client: true,
      property: true,
      assignedTechnician: true,
      estimate: { select: { totalCents: true } },
      invoices: { select: { totalCents: true } },
      visits: { where: { status: { not: "CANCELED" } }, orderBy: { startsAt: "asc" } },
      timeEntries: { select: { userId: true } },
      workOpportunity: { select: { id: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  if (viewer.role !== "TECHNICIAN") return jobs;
  return jobs.filter((job) => technicianSeesJob(job, viewer.userId)).map((job) => ({ ...job, estimate: null, invoices: [] }));
}

export async function getJob(viewer: Viewer, id: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "jobs.view");
  const job = await prisma.job.findFirst({ where: { id, companyId }, include: jobInclude });
  if (!job) return null;
  if (viewer.role === "TECHNICIAN" && !technicianSeesJob(job, viewer.userId)) return null;
  if (viewer.role === "TECHNICIAN") {
    return {
      ...job,
      estimate: null,
      invoices: [],
      expenses: [],
      timeEntries: job.timeEntries.map((entry) => ({
        ...entry,
        user: { ...entry.user, hourlyCostCents: 0 },
      })),
    };
  }
  return job;
}

export async function createJob(
  viewer: Viewer,
  input: { clientId: string; propertyId?: string | null; title: string; description?: string; lines?: { description: string; details?: string | null; quantity: number; unitPriceCents: number; taxable: boolean; kind?: string }[]; clientMessage?: string; terms?: string; clientWorkOrder?: string; customFields?: DocumentFieldInput[]; hideQty?: boolean; hideUnitPrice?: boolean; hideLineTotal?: boolean; hideTotals?: boolean },
) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "jobs.write");
  await requireActiveCompany(companyId, viewer);
  const title = input.title.trim();
  if (!title) throw new AuthError("Add a job title.");
  const client = await prisma.client.findFirst({ where: { id: input.clientId, companyId } });
  if (!client) throw new AuthError("That client is not in your company.");
  const { resolvePropertyId } = await import("@/server/scope");
  const propertyId = await resolvePropertyId(companyId, client.id, input.propertyId);
  const job = await prisma.job.create({
    data: {
      companyId,
      clientId: client.id,
      propertyId,
      number: await nextNumber(companyId, "job"),
      title,
      description: input.description?.trim() || "",
      clientMessage: input.clientMessage?.trim() || "",
      terms: input.terms?.trim() || "",
      clientWorkOrder: input.clientWorkOrder?.trim() || "",
      hideQty: input.hideQty === true,
      hideUnitPrice: input.hideUnitPrice === true,
      hideLineTotal: input.hideLineTotal === true,
      hideTotals: input.hideTotals === true,
      status: "UNSCHEDULED",
      createdById: viewer.userId,
      lines: input.lines?.length
        ? {
            create: input.lines.map((line, index) => ({
              description: line.description,
              details: line.details?.trim() || null,
              quantity: line.kind === "TEXT" ? 0 : line.quantity || 1,
              unitPriceCents: line.kind === "TEXT" ? 0 : line.unitPriceCents,
              taxable: line.kind === "TEXT" ? false : line.taxable,
              kind: line.kind === "TEXT" ? "TEXT" : "ITEM",
              sortOrder: index,
            })),
          }
        : undefined,
    },
  });
  await saveDocumentFields(companyId, "JOB", job.id, input.customFields);
  return job;
}

export async function saveJobReferences(
  viewer: Viewer,
  id: string,
  input: { clientWorkOrder: string; customFields?: DocumentFieldInput[] },
) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "jobs.write");
  await requireActiveCompany(companyId, viewer);
  const job = await prisma.job.findFirst({ where: { id, companyId } });
  if (!job) throw new AuthError("That job is not in your company.");
  const updated = await prisma.job.update({
    where: { id: job.id },
    data: {
      clientWorkOrder: input.clientWorkOrder.trim(),
    },
  });
  await saveDocumentFields(companyId, "JOB", job.id, input.customFields);
  return updated;
}

export async function createJobFromEstimate(viewer: Viewer, estimateId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "jobs.write");
  await requireActiveCompany(companyId, viewer);
  const estimate = await prisma.estimate.findFirst({ where: { id: estimateId, companyId }, include: { job: true } });
  if (!estimate) throw new AuthError("That estimate is not in your company.");
  if (estimate.job) return estimate.job;
  if (estimate.status === "DECLINED") {
    throw new AuthError("A declined quote cannot become a job.");
  }
  const job = await prisma.job.create({
    data: {
      companyId,
      clientId: estimate.clientId,
      propertyId: estimate.propertyId,
      requestId: estimate.requestId,
      estimateId: estimate.id,
      number: await nextNumber(companyId, "job"),
      title: estimate.title,
      description: estimate.notes,
      status: "UNSCHEDULED",
      createdById: viewer.userId,
    },
  });
  await prisma.estimate.update({ where: { id: estimate.id }, data: { status: "CONVERTED" } });
  if (estimate.requestId) {
    await prisma.request.updateMany({
      where: { id: estimate.requestId, companyId, status: { notIn: ["LOST", "CLOSED"] } },
      data: { status: "CONVERTED" },
    });
  }
  return job;
}

export async function updateJob(
  viewer: Viewer,
  id: string,
  input: { status?: JobStatus; assignedTechnicianId?: string | null; internalNote?: string; description?: string; number?: string },
) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "jobs.write");
  await requireActiveCompany(companyId, viewer);
  const job = await prisma.job.findFirst({ where: { id, companyId } });
  if (!job) throw new AuthError("That job is not in your company.");
  if (input.assignedTechnicianId) {
    const tech = await prisma.user.findFirst({
      where: { id: input.assignedTechnicianId, companyId, active: true, role: { in: ["TECHNICIAN", "MANAGER", "ADMIN"] } },
    });
    if (!tech) throw new AuthError("Choose a person in this company.");
  }
  const nextNumberValue = input.number?.trim();
  if (nextNumberValue) {
    const { assertUniqueNumber } = await import("@/server/numbers");
    await assertUniqueNumber(companyId, "job", nextNumberValue, id);
  }
  const updated = await prisma.job.update({
    where: { id },
    data: {
      ...(nextNumberValue ? { number: nextNumberValue } : {}),
      ...(input.status ? { status: input.status } : {}),
      ...(input.assignedTechnicianId !== undefined ? { assignedTechnicianId: input.assignedTechnicianId } : {}),
      ...(input.internalNote !== undefined ? { internalNote: input.internalNote } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
    },
    include: { property: true },
  });
  if (input.assignedTechnicianId !== undefined && input.assignedTechnicianId !== job.assignedTechnicianId) {
    const { notifyTechnicianAssignment } = await import("@/server/appointment-notices");
    const address = updated.property ? `${updated.property.line1}, ${updated.property.city}` : "";
    if (job.assignedTechnicianId) {
      await notifyTechnicianAssignment({
        companyId,
        previousTechnicianId: job.assignedTechnicianId,
        title: updated.title,
        address,
        href: `/jobs/${updated.id}`,
        action: "unassigned",
      });
    }
    if (input.assignedTechnicianId) {
      await notifyTechnicianAssignment({
        companyId,
        technicianId: input.assignedTechnicianId,
        title: updated.title,
        address,
        href: `/jobs/${updated.id}`,
        action: "assigned",
      });
    }
  }
  if (nextNumberValue) {
    const { bumpNumberCounter } = await import("@/server/numbers");
    await bumpNumberCounter(companyId, "job", nextNumberValue);
  }
  if (input.status === "COMPLETED" && job.status !== "COMPLETED") {
    const { sendJobClosureFollowUp } = await import("@/server/client-followups");
    await sendJobClosureFollowUp(updated.id).catch(() => null);
  }
  return updated;
}

export async function jobFinancials(viewer: Viewer, jobId: string) {
  if (!can(accessRole(viewer), "books.view")) return null;
  const companyId = assertCompany(viewer);
  const job = await prisma.job.findFirst({
    where: { id: jobId, companyId },
    include: {
      invoices: true,
      expenses: true,
      timeEntries: { include: { user: true } },
      estimate: { include: { lines: true } },
    },
  });
  if (!job) return null;
  const invoicedCents = job.invoices
    .filter((invoice) => invoice.status !== "VOID")
    .reduce((sum, invoice) => sum + invoice.totalCents, 0);
  const collectedCents = job.invoices
    .filter((invoice) => invoice.status !== "VOID")
    .reduce((sum, invoice) => sum + invoice.amountPaidCents, 0);
  const expenseCents = job.expenses
    .filter((expense) => expense.status === "APPROVED")
    .reduce((sum, expense) => sum + expense.amountCents, 0);
  const labor = job.timeEntries
    .filter((entry) => entry.status === "APPROVED" && entry.clockOut)
    .reduce((sum, entry) => sum + laborCents(hoursBetween(entry.clockIn, entry.clockOut!), entry.user.hourlyCostCents), 0);
  const profit = jobProfit({ invoicedCents, laborCents: labor, expenseCents });
  const estimatedCents = job.estimate
    ? job.estimate.lines.reduce(
        (sum, line) => sum + lineAmountCents({ quantity: Number(line.quantity), unitPriceCents: line.unitPriceCents }),
        0,
      )
    : null;
  return { invoicedCents, collectedCents, expenseCents, laborCents: labor, estimatedCents, ...profit };
}
