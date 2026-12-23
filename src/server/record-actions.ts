import { prisma } from "@/lib/db";
import { todayKey } from "@/lib/dates";
import { AuthError, assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { publicToken } from "@/lib/token";
import { lineData, nextNumber } from "@/server/numbers";
import { decimalToNumber, requireActiveCompany } from "@/server/scope";
import { recordPayment } from "@/server/invoices";

function assertSignature(data: string) {
  if (!data.startsWith("data:image/png;base64,")) throw new AuthError("Add a signature before saving.");
  if (data.length > 350_000) throw new AuthError("That signature image is too large. Clear it and sign again.");
  return data;
}

export async function createJobFromRequest(viewer: Viewer, requestId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "jobs.write");
  await requireActiveCompany(companyId, viewer);
  const request = await prisma.request.findFirst({
    where: { id: requestId, companyId },
    include: { jobs: { where: { status: { not: "CANCELED" } }, orderBy: { createdAt: "desc" } } },
  });
  if (!request) throw new AuthError("That request is not in your company.");
  if (request.jobs[0]) return request.jobs[0];
  const job = await prisma.job.create({
    data: {
      companyId,
      clientId: request.clientId,
      propertyId: request.propertyId,
      requestId: request.id,
      number: await nextNumber(companyId, "job"),
      title: request.title,
      description: request.description,
      status: "UNSCHEDULED",
      createdById: viewer.userId,
    },
  });
  await prisma.request.updateMany({
    where: { id: request.id, companyId, status: { notIn: ["LOST", "CLOSED"] } },
    data: { status: "CONVERTED" },
  });
  return job;
}

export async function archiveRequest(viewer: Viewer, requestId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "pipeline.write");
  await requireActiveCompany(companyId, viewer);
  const request = await prisma.request.findFirst({ where: { id: requestId, companyId } });
  if (!request) throw new AuthError("That request is not in your company.");
  return prisma.request.update({ where: { id: request.id }, data: { status: "CLOSED" } });
}

export async function deleteRequest(viewer: Viewer, requestId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "pipeline.write");
  await requireActiveCompany(companyId, viewer);
  const request = await prisma.request.findFirst({ where: { id: requestId, companyId } });
  if (!request) throw new AuthError("That request is not in your company.");
  await prisma.$transaction([
    prisma.fieldPhoto.deleteMany({ where: { requestId, companyId } }),
    prisma.fieldNote.deleteMany({ where: { requestId, companyId } }),
    prisma.fieldCheckIn.deleteMany({ where: { requestId, companyId } }),
    prisma.visit.deleteMany({ where: { requestId, companyId } }),
    prisma.estimate.updateMany({ where: { requestId, companyId }, data: { requestId: null } }),
    prisma.job.updateMany({ where: { requestId, companyId }, data: { requestId: null } }),
    prisma.request.delete({ where: { id: requestId } }),
  ]);
}

export async function duplicateEstimate(viewer: Viewer, estimateId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "estimates.write");
  await requireActiveCompany(companyId, viewer);
  const estimate = await prisma.estimate.findFirst({
    where: { id: estimateId, companyId },
    include: { lines: { orderBy: { sortOrder: "asc" } } },
  });
  if (!estimate) throw new AuthError("That quote is not in your company.");
  return prisma.estimate.create({
    data: {
      companyId,
      clientId: estimate.clientId,
      propertyId: estimate.propertyId,
      number: await nextNumber(companyId, "estimate"),
      title: estimate.title,
      status: "DRAFT",
      issueDate: new Date(),
      expiryDate: estimate.expiryDate,
      taxPercent: estimate.taxPercent,
      discountType: estimate.discountType,
      discountPercent: estimate.discountPercent,
      discountCents: estimate.discountCents,
      descriptionOfWork: estimate.descriptionOfWork,
      notes: estimate.notes,
      terms: estimate.terms,
      internalNote: estimate.internalNote,
      publicToken: publicToken(),
      subtotalCents: estimate.subtotalCents,
      taxCents: estimate.taxCents,
      totalCents: estimate.totalCents,
      createdById: viewer.userId,
      lines: {
        create: lineData(
          estimate.lines.map((line) => ({
            description: line.description,
            details: line.details,
            quantity: decimalToNumber(line.quantity),
            unitPriceCents: line.unitPriceCents,
            taxable: line.taxable,
          })),
        ),
      },
    },
  });
}

export async function markEstimateAwaiting(viewer: Viewer, estimateId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "estimates.write");
  await requireActiveCompany(companyId, viewer);
  const estimate = await prisma.estimate.findFirst({ where: { id: estimateId, companyId } });
  if (!estimate) throw new AuthError("That quote is not in your company.");
  if (estimate.status === "CONVERTED" || estimate.status === "DECLINED") {
    throw new AuthError("This quote can no longer be marked awaiting response.");
  }
  return prisma.estimate.update({
    where: { id: estimate.id },
    data: { status: "SENT", sentAt: estimate.sentAt ?? new Date(), declinedAt: null },
  });
}

export async function collectEstimateSignature(
  viewer: Viewer,
  estimateId: string,
  input: { name: string; signatureData: string },
) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "estimates.write");
  await requireActiveCompany(companyId, viewer);
  const estimate = await prisma.estimate.findFirst({ where: { id: estimateId, companyId } });
  if (!estimate) throw new AuthError("That quote is not in your company.");
  if (estimate.status === "DECLINED") throw new AuthError("A declined quote cannot be signed.");
  const name = input.name.trim();
  if (name.length < 2) throw new AuthError("Type the signer's name.");
  const signedAt = new Date();
  return prisma.estimate.update({
    where: { id: estimate.id },
    data: {
      status: estimate.status === "CONVERTED" ? "CONVERTED" : "APPROVED",
      decisionName: name,
      signedByName: name,
      signedAt,
      signatureData: assertSignature(input.signatureData),
      approvedAt: estimate.approvedAt ?? signedAt,
      declinedAt: null,
    },
  });
}

export async function deleteEstimate(viewer: Viewer, estimateId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "estimates.write");
  await requireActiveCompany(companyId, viewer);
  const estimate = await prisma.estimate.findFirst({
    where: { id: estimateId, companyId },
    include: { job: true, invoices: { select: { id: true } } },
  });
  if (!estimate) throw new AuthError("That quote is not in your company.");
  if (estimate.job || estimate.invoices.length > 0) {
    throw new AuthError("Remove the linked job and invoices before deleting this quote.");
  }
  await prisma.estimate.delete({ where: { id: estimate.id } });
}

export async function duplicateJob(viewer: Viewer, jobId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "jobs.write");
  await requireActiveCompany(companyId, viewer);
  const job = await prisma.job.findFirst({
    where: { id: jobId, companyId },
    include: { estimate: { include: { lines: { orderBy: { sortOrder: "asc" } } } } },
  });
  if (!job) throw new AuthError("That job is not in your company.");
  const lineSummary = job.estimate?.lines
    .map((line) => `${line.description} × ${decimalToNumber(line.quantity)}`)
    .join("\n");
  return prisma.job.create({
    data: {
      companyId,
      clientId: job.clientId,
      propertyId: job.propertyId,
      number: await nextNumber(companyId, "job"),
      title: job.title,
      description: [job.description, lineSummary].filter(Boolean).join("\n\n"),
      status: "UNSCHEDULED",
      internalNote: job.internalNote,
      createdById: viewer.userId,
    },
  });
}

export async function collectJobSignature(
  viewer: Viewer,
  jobId: string,
  input: { name: string; signatureData: string },
) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "jobs.write");
  await requireActiveCompany(companyId, viewer);
  const job = await prisma.job.findFirst({ where: { id: jobId, companyId } });
  if (!job) throw new AuthError("That job is not in your company.");
  const name = input.name.trim();
  if (name.length < 2) throw new AuthError("Type the signer's name.");
  return prisma.job.update({
    where: { id: job.id },
    data: {
      signedByName: name,
      signedAt: new Date(),
      signatureData: assertSignature(input.signatureData),
    },
  });
}

export async function deleteJob(viewer: Viewer, jobId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "jobs.write");
  await requireActiveCompany(companyId, viewer);
  const job = await prisma.job.findFirst({
    where: { id: jobId, companyId },
    include: { invoices: { select: { id: true } } },
  });
  if (!job) throw new AuthError("That job is not in your company.");
  if (job.invoices.length > 0) throw new AuthError("Delete or void the invoices on this job first.");
  await prisma.$transaction([
    prisma.fieldPhoto.deleteMany({ where: { jobId, companyId } }),
    prisma.fieldNote.deleteMany({ where: { jobId, companyId } }),
    prisma.fieldCheckIn.deleteMany({ where: { jobId, companyId } }),
    prisma.visit.deleteMany({ where: { jobId, companyId } }),
    prisma.timeEntry.updateMany({ where: { jobId, companyId }, data: { jobId: null } }),
    prisma.expense.updateMany({ where: { jobId, companyId }, data: { jobId: null } }),
    prisma.job.delete({ where: { id: jobId } }),
  ]);
}

export async function duplicateInvoice(viewer: Viewer, invoiceId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "invoices.write");
  await requireActiveCompany(companyId, viewer);
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, companyId },
    include: { lines: { orderBy: { sortOrder: "asc" } } },
  });
  if (!invoice) throw new AuthError("That invoice is not in your company.");
  return prisma.invoice.create({
    data: {
      companyId,
      clientId: invoice.clientId,
      propertyId: invoice.propertyId,
      jobId: invoice.jobId,
      estimateId: invoice.estimateId,
      number: await nextNumber(companyId, "invoice"),
      title: invoice.title,
      status: "DRAFT",
      issueDate: new Date(),
      dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      taxPercent: invoice.taxPercent,
      discountType: invoice.discountType,
      discountPercent: invoice.discountPercent,
      discountCents: invoice.discountCents,
      notes: invoice.notes,
      terms: invoice.terms,
      internalNote: invoice.internalNote,
      publicToken: publicToken(),
      subtotalCents: invoice.subtotalCents,
      discountTotalCents: invoice.discountTotalCents,
      taxCents: invoice.taxCents,
      totalCents: invoice.totalCents,
      amountPaidCents: 0,
      balanceCents: invoice.totalCents,
      createdById: viewer.userId,
      lines: {
        create: lineData(
          invoice.lines.map((line) => ({
            description: line.description,
            details: line.details,
            quantity: decimalToNumber(line.quantity),
            unitPriceCents: line.unitPriceCents,
            taxable: line.taxable,
          })),
        ),
      },
    },
  });
}

export async function closeInvoice(viewer: Viewer, invoiceId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "invoices.write");
  await requireActiveCompany(companyId, viewer);
  const invoice = await prisma.invoice.findFirst({ where: { id: invoiceId, companyId } });
  if (!invoice) throw new AuthError("That invoice is not in your company.");
  if (invoice.status === "VOID") throw new AuthError("A void invoice cannot be closed.");
  if (invoice.balanceCents <= 0) return invoice;
  return recordPayment(viewer, invoice.id, {
    amountCents: invoice.balanceCents,
    method: "OTHER",
    receivedAt: todayKey(),
    reference: "Closed",
    note: "Closed from the invoice menu",
  });
}

export async function deleteInvoice(viewer: Viewer, invoiceId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "invoices.write");
  await requireActiveCompany(companyId, viewer);
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, companyId },
    include: { payments: { select: { id: true } } },
  });
  if (!invoice) throw new AuthError("That invoice is not in your company.");
  if (invoice.payments.length > 0) throw new AuthError("Invoices with payments cannot be deleted. Void it instead.");
  await prisma.invoice.delete({ where: { id: invoice.id } });
}
