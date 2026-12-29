-- CreateEnum
CREATE TYPE "VendorPayoutProvider" AS ENUM ('MERCURY_ACH', 'STRIPE_GLOBAL_PAYOUT', 'MANUAL_ACH', 'CHECK', 'OTHER');

-- CreateEnum
CREATE TYPE "VendorPayoutStatus" AS ENUM ('PROCESSING', 'PAID', 'FAILED');

-- AlterTable
ALTER TABLE "Company" ADD COLUMN "payoutAccountHolder" TEXT;
ALTER TABLE "Company" ADD COLUMN "payoutBankName" TEXT;
ALTER TABLE "Company" ADD COLUMN "payoutAccountType" TEXT;
ALTER TABLE "Company" ADD COLUMN "payoutRoutingLast4" TEXT;
ALTER TABLE "Company" ADD COLUMN "payoutAccountLast4" TEXT;
ALTER TABLE "Company" ADD COLUMN "payoutBankEncrypted" TEXT;
ALTER TABLE "Company" ADD COLUMN "mercuryRecipientId" TEXT;
ALTER TABLE "Company" ADD COLUMN "stripePayoutRecipientId" TEXT;

-- CreateTable
CREATE TABLE "VendorPayout" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "amountCents" INTEGER NOT NULL,
    "provider" "VendorPayoutProvider" NOT NULL,
    "status" "VendorPayoutStatus" NOT NULL DEFAULT 'PROCESSING',
    "providerReference" TEXT,
    "note" TEXT,
    "errorMessage" TEXT,
    "paidAt" TIMESTAMP(3),
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VendorPayout_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "WorkOpportunity" ADD COLUMN "vendorPayoutId" TEXT;
ALTER TABLE "WorkOpportunity" ADD COLUMN "paidOutAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "VendorPayout_companyId_createdAt_idx" ON "VendorPayout"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "VendorPayout_status_createdAt_idx" ON "VendorPayout"("status", "createdAt");

-- CreateIndex
CREATE INDEX "WorkOpportunity_vendorPayoutId_idx" ON "WorkOpportunity"("vendorPayoutId");

-- AddForeignKey
ALTER TABLE "VendorPayout" ADD CONSTRAINT "VendorPayout_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorPayout" ADD CONSTRAINT "VendorPayout_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOpportunity" ADD CONSTRAINT "WorkOpportunity_vendorPayoutId_fkey" FOREIGN KEY ("vendorPayoutId") REFERENCES "VendorPayout"("id") ON DELETE SET NULL ON UPDATE CASCADE;
