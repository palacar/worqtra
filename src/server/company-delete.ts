import fs from "fs";
import path from "path";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { uploadsRoot } from "@/lib/storage";

export async function deleteCompanyRecords(companyId: string, tx: Prisma.TransactionClient = prisma) {
  await tx.payment.deleteMany({ where: { companyId } });
  await tx.invoiceLine.deleteMany({ where: { invoice: { companyId } } });
  await tx.invoice.deleteMany({ where: { companyId } });
  await tx.fieldPhoto.deleteMany({ where: { companyId } });
  await tx.fieldNote.deleteMany({ where: { companyId } });
  await tx.fieldCheckInAudit.deleteMany({ where: { companyId } });
  await tx.fieldCheckIn.deleteMany({ where: { companyId } });
  await tx.scheduledNotice.deleteMany({ where: { companyId } });
  await tx.visit.deleteMany({ where: { companyId } });
  await tx.timeEntryAudit.deleteMany({ where: { companyId } });
  await tx.timeEntry.deleteMany({ where: { companyId } });
  await tx.expense.deleteMany({ where: { companyId } });
  await tx.quoteMessage.deleteMany({ where: { companyId } });
  await tx.estimateLine.deleteMany({ where: { estimate: { companyId } } });
  await tx.job.deleteMany({ where: { companyId } });
  await tx.estimate.deleteMany({ where: { companyId } });
  await tx.quoteTemplateItem.deleteMany({ where: { template: { companyId } } });
  await tx.quoteTemplate.deleteMany({ where: { companyId } });
  await tx.request.deleteMany({ where: { companyId } });
  await tx.property.deleteMany({ where: { companyId } });
  await tx.portalSession.deleteMany({ where: { client: { companyId } } });
  await tx.portalMagicLink.deleteMany({ where: { client: { companyId } } });
  await tx.client.deleteMany({ where: { companyId } });
  await tx.message.deleteMany({ where: { companyId } });
  await tx.supportTicket.deleteMany({ where: { companyId } });
  await tx.billingEvent.deleteMany({ where: { companyId } });
  await tx.subscriptionEvent.deleteMany({ where: { companyId } });
  await tx.promoRedemption.deleteMany({ where: { companyId } });
  await tx.workOpportunityMessage.deleteMany({ where: { companyId } });
  await tx.workOpportunityTarget.deleteMany({ where: { companyId } });
  await tx.workOpportunity.updateMany({ where: { acceptedCompanyId: companyId }, data: { acceptedCompanyId: null, linkedJobId: null, vendorPayoutId: null, paidOutAt: null } });
  await tx.vendorPayout.deleteMany({ where: { companyId } });
  await tx.notification.deleteMany({ where: { companyId } });
  await tx.pushSubscription.deleteMany({ where: { user: { companyId } } });
  await tx.user.deleteMany({ where: { companyId } });
  await tx.company.delete({ where: { id: companyId } });
}

export async function removeCompanyUploads(companyId: string) {
  const folder = path.join(uploadsRoot(), companyId);
  await fs.promises.rm(folder, { recursive: true, force: true });
}
