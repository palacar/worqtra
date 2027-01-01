import fs from "fs";
import path from "path";
import { prisma } from "@/lib/db";
import { canDeleteClients, assertCompany, ForbiddenError, type Viewer } from "@/lib/guards";
import { resolveUpload, uploadsRoot } from "@/lib/storage";
import { requireActiveCompany } from "@/server/scope";

function collectKeys(value: unknown, keys: Set<string>) {
  if (typeof value === "string" && /^[a-zA-Z0-9_-]+\/[a-zA-Z0-9._-]+$/.test(value)) keys.add(value);
  else if (Array.isArray(value)) value.forEach((item) => collectKeys(item, keys));
  else if (value && typeof value === "object") Object.values(value).forEach((item) => collectKeys(item, keys));
}

export async function deleteClient(viewer: Viewer, clientId: string) {
  const companyId = assertCompany(viewer);
  if (!canDeleteClients(viewer)) throw new ForbiddenError("Forbidden");
  await requireActiveCompany(companyId, viewer);
  const client = await prisma.client.findFirst({ where: { id: clientId, companyId } });
  if (!client) throw new ForbiddenError("Forbidden");

  const [requests, estimates, jobs, invoices, files, submissions] = await Promise.all([
    prisma.request.findMany({ where: { companyId, clientId }, select: { id: true } }),
    prisma.estimate.findMany({ where: { companyId, clientId }, select: { id: true } }),
    prisma.job.findMany({ where: { companyId, clientId }, select: { id: true } }),
    prisma.invoice.findMany({ where: { companyId, clientId }, select: { id: true } }),
    prisma.clientFile.findMany({ where: { companyId, clientId }, select: { storageKey: true } }),
    prisma.formSubmission.findMany({ where: { companyId, clientId }, select: { id: true, answers: true } }),
  ]);
  const requestIds = requests.map((row) => row.id);
  const estimateIds = estimates.map((row) => row.id);
  const jobIds = jobs.map((row) => row.id);
  const invoiceIds = invoices.map((row) => row.id);
  const documentIds = [...estimateIds, ...jobIds, ...invoiceIds, ...requestIds];

  const [photos, images, visits, expenses] = await Promise.all([
    prisma.fieldPhoto.findMany({
      where: { companyId, OR: [{ jobId: { in: jobIds } }, { requestId: { in: requestIds } }] },
      select: { storageKey: true },
    }),
    documentIds.length
      ? prisma.documentImage.findMany({ where: { companyId, documentId: { in: documentIds } }, select: { storageKey: true } })
      : Promise.resolve([]),
    prisma.visit.findMany({
      where: { companyId, OR: [{ jobId: { in: jobIds } }, { requestId: { in: requestIds } }] },
      select: { id: true },
    }),
    jobIds.length
      ? prisma.expense.findMany({ where: { companyId, jobId: { in: jobIds } }, select: { id: true, receiptPath: true } })
      : Promise.resolve([]),
  ]);

  const keys = new Set<string>();
  for (const file of files) keys.add(file.storageKey);
  for (const photo of photos) keys.add(photo.storageKey);
  for (const image of images) keys.add(image.storageKey);
  for (const expense of expenses) if (expense.receiptPath) keys.add(expense.receiptPath);
  for (const submission of submissions) {
    try {
      collectKeys(JSON.parse(submission.answers || "{}"), keys);
    } catch {
      // Ignore unreadable submission payloads; the row is still deleted.
    }
  }

  const visitIds = visits.map((visit) => visit.id);
  const checkIns = await prisma.fieldCheckIn.findMany({
    where: { companyId, OR: [{ jobId: { in: jobIds } }, { requestId: { in: requestIds } }] },
    select: { id: true },
  });
  const checkInIds = checkIns.map((row) => row.id);
  const timeEntries = jobIds.length
    ? await prisma.timeEntry.findMany({ where: { companyId, jobId: { in: jobIds } }, select: { id: true } })
    : [];
  const timeEntryIds = timeEntries.map((row) => row.id);

  await prisma.$transaction(async (tx) => {
    if (jobIds.length) {
      await tx.workOpportunity.updateMany({
        where: { linkedJobId: { in: jobIds }, status: { in: ["OPEN", "ACCEPTED"] } },
        data: {
          linkedJobId: null,
          status: "CANCELED",
          canceledAt: new Date(),
          cancelReason: "Client deleted",
        },
      });
      await tx.workOpportunity.updateMany({
        where: { linkedJobId: { in: jobIds } },
        data: { linkedJobId: null },
      });
    }
    if (visitIds.length) await tx.scheduledNotice.deleteMany({ where: { companyId, visitId: { in: visitIds } } });
    await tx.scheduledNotice.deleteMany({ where: { companyId, clientId } });
    if (invoiceIds.length) {
      await tx.payment.deleteMany({ where: { invoiceId: { in: invoiceIds } } });
      await tx.invoiceLine.deleteMany({ where: { invoiceId: { in: invoiceIds } } });
      await tx.invoice.deleteMany({ where: { id: { in: invoiceIds } } });
    }
    if (checkInIds.length) {
      await tx.fieldCheckInAudit.deleteMany({ where: { fieldCheckInId: { in: checkInIds } } });
      await tx.fieldPhoto.deleteMany({ where: { checkInId: { in: checkInIds } } });
    }
    await tx.fieldPhoto.deleteMany({ where: { companyId, OR: [{ jobId: { in: jobIds } }, { requestId: { in: requestIds } }] } });
    await tx.fieldNote.deleteMany({ where: { companyId, OR: [{ jobId: { in: jobIds } }, { requestId: { in: requestIds } }] } });
    await tx.fieldCheckIn.deleteMany({ where: { companyId, OR: [{ jobId: { in: jobIds } }, { requestId: { in: requestIds } }] } });
    if (timeEntryIds.length) await tx.timeEntryAudit.deleteMany({ where: { timeEntryId: { in: timeEntryIds } } });
    await tx.timeEntry.deleteMany({ where: { companyId, jobId: { in: jobIds } } });
    await tx.expense.deleteMany({ where: { companyId, jobId: { in: jobIds } } });
    await tx.visit.deleteMany({ where: { companyId, OR: [{ jobId: { in: jobIds } }, { requestId: { in: requestIds } }] } });
    if (jobIds.length) {
      await tx.jobLine.deleteMany({ where: { jobId: { in: jobIds } } });
      await tx.job.deleteMany({ where: { id: { in: jobIds } } });
    }
    await tx.quoteMessage.deleteMany({ where: { companyId, clientId } });
    if (estimateIds.length) {
      await tx.estimateLine.deleteMany({ where: { estimateId: { in: estimateIds } } });
      await tx.estimate.deleteMany({ where: { id: { in: estimateIds } } });
    }
    if (documentIds.length) {
      await tx.documentImage.deleteMany({ where: { companyId, documentId: { in: documentIds } } });
      await tx.documentFieldValue.deleteMany({ where: { documentId: { in: documentIds } } });
      await tx.message.deleteMany({ where: { companyId, documentId: { in: documentIds } } });
    }
    await tx.formSubmission.deleteMany({ where: { companyId, clientId } });
    if (requestIds.length) await tx.request.deleteMany({ where: { id: { in: requestIds } } });
    await tx.property.deleteMany({ where: { companyId, clientId } });
    await tx.clientFollowUpSend.deleteMany({ where: { companyId, clientId } });
    await tx.client.delete({ where: { id: clientId } });
    const hrefs = [clientId, ...documentIds];
    if (hrefs.length) {
      await tx.notification.deleteMany({
        where: { companyId, OR: hrefs.map((id) => ({ href: { contains: id } })) },
      });
    }
    await tx.clientDeletionLog.create({
      data: {
        companyId,
        clientId,
        clientName: client.name,
        actorUserId: viewer.userId,
        actorName: viewer.name,
      },
    });
  });

  const root = uploadsRoot();
  for (const key of keys) {
    const full = resolveUpload(key) ?? path.resolve(root, key);
    if (!full.startsWith(root + path.sep)) continue;
    await fs.promises.rm(full, { force: true });
  }

  return { id: clientId, name: client.name };
}
