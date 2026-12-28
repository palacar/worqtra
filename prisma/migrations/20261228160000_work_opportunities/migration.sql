-- CreateEnum
CREATE TYPE "VendorStatus" AS ENUM ('NOT_ENROLLED', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "WorkOpportunityStatus" AS ENUM ('OPEN', 'ACCEPTED', 'CANCELED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "WorkPricingMode" AS ENUM ('FIXED_PAYOUT', 'REQUEST_QUOTE');

-- CreateEnum
CREATE TYPE "WorkMessageRole" AS ENUM ('MASTER', 'COMPANY');

-- AlterTable
ALTER TABLE "Company" ADD COLUMN "workNetworkOptIn" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Company" ADD COLUMN "vendorStatus" "VendorStatus" NOT NULL DEFAULT 'NOT_ENROLLED';
ALTER TABLE "Company" ADD COLUMN "vendorReviewNote" TEXT;
ALTER TABLE "Company" ADD COLUMN "vendorTrades" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Company" ADD COLUMN "vendorStates" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Company" ADD COLUMN "vendorCities" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Company" ADD COLUMN "w9FilePath" TEXT;
ALTER TABLE "Company" ADD COLUMN "w9FileName" TEXT;
ALTER TABLE "Company" ADD COLUMN "w9UploadedAt" TIMESTAMP(3);
ALTER TABLE "Company" ADD COLUMN "coiFilePath" TEXT;
ALTER TABLE "Company" ADD COLUMN "coiFileName" TEXT;
ALTER TABLE "Company" ADD COLUMN "coiUploadedAt" TIMESTAMP(3);
ALTER TABLE "Company" ADD COLUMN "coiExpiresAt" TIMESTAMP(3);
ALTER TABLE "Company" ADD COLUMN "vendorApprovedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "WorkOpportunity" (
    "id" TEXT NOT NULL,
    "workOrderNumber" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "trades" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "propertyAddress" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "zip" TEXT NOT NULL,
    "contactName" TEXT,
    "contactPhone" TEXT,
    "contactEmail" TEXT,
    "pricingMode" "WorkPricingMode" NOT NULL,
    "payoutCents" INTEGER,
    "dueDate" TIMESTAMP(3),
    "status" "WorkOpportunityStatus" NOT NULL DEFAULT 'OPEN',
    "acceptWindowMinutes" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedCompanyId" TEXT,
    "acceptedAt" TIMESTAMP(3),
    "linkedJobId" TEXT,
    "canceledAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkOpportunity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOpportunityTarget" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "declinedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "WorkOpportunityTarget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOpportunityMessage" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "senderUserId" TEXT NOT NULL,
    "senderRole" "WorkMessageRole" NOT NULL,
    "companyId" TEXT,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkOpportunityMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WorkOpportunity_workOrderNumber_key" ON "WorkOpportunity"("workOrderNumber");

-- CreateIndex
CREATE UNIQUE INDEX "WorkOpportunity_linkedJobId_key" ON "WorkOpportunity"("linkedJobId");

-- CreateIndex
CREATE INDEX "WorkOpportunity_status_expiresAt_idx" ON "WorkOpportunity"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "WorkOpportunity_acceptedCompanyId_idx" ON "WorkOpportunity"("acceptedCompanyId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkOpportunityTarget_opportunityId_companyId_key" ON "WorkOpportunityTarget"("opportunityId", "companyId");

-- CreateIndex
CREATE INDEX "WorkOpportunityTarget_companyId_declinedAt_idx" ON "WorkOpportunityTarget"("companyId", "declinedAt");

-- CreateIndex
CREATE INDEX "WorkOpportunityMessage_opportunityId_createdAt_idx" ON "WorkOpportunityMessage"("opportunityId", "createdAt");

-- AddForeignKey
ALTER TABLE "WorkOpportunity" ADD CONSTRAINT "WorkOpportunity_acceptedCompanyId_fkey" FOREIGN KEY ("acceptedCompanyId") REFERENCES "Company"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOpportunity" ADD CONSTRAINT "WorkOpportunity_linkedJobId_fkey" FOREIGN KEY ("linkedJobId") REFERENCES "Job"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOpportunity" ADD CONSTRAINT "WorkOpportunity_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOpportunityTarget" ADD CONSTRAINT "WorkOpportunityTarget_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "WorkOpportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOpportunityTarget" ADD CONSTRAINT "WorkOpportunityTarget_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOpportunityMessage" ADD CONSTRAINT "WorkOpportunityMessage_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "WorkOpportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOpportunityMessage" ADD CONSTRAINT "WorkOpportunityMessage_senderUserId_fkey" FOREIGN KEY ("senderUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOpportunityMessage" ADD CONSTRAINT "WorkOpportunityMessage_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE SET NULL ON UPDATE CASCADE;
