-- AlterEnum
ALTER TYPE "RequestStatus" ADD VALUE 'CONVERTED';
ALTER TYPE "EstimateStatus" ADD VALUE 'CHANGES_REQUESTED';

-- AlterTable
ALTER TABLE "Client" ADD COLUMN "portalToken" TEXT;

UPDATE "Client"
SET "portalToken" = 'pt_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
WHERE "portalToken" IS NULL;

ALTER TABLE "Client" ALTER COLUMN "portalToken" SET NOT NULL;

CREATE UNIQUE INDEX "Client_portalToken_key" ON "Client"("portalToken");

ALTER TABLE "Estimate" ADD COLUMN "signedByName" TEXT;
ALTER TABLE "Estimate" ADD COLUMN "signedAt" TIMESTAMP(3);
ALTER TABLE "Estimate" ADD COLUMN "signatureData" TEXT;

-- CreateTable
CREATE TABLE "QuoteMessage" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "estimateId" TEXT NOT NULL,
    "authorRole" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "officeReadAt" TIMESTAMP(3),
    "clientReadAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuoteMessage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "QuoteMessage_companyId_estimateId_createdAt_idx" ON "QuoteMessage"("companyId", "estimateId", "createdAt");
CREATE INDEX "QuoteMessage_companyId_officeReadAt_idx" ON "QuoteMessage"("companyId", "officeReadAt");
CREATE INDEX "QuoteMessage_clientId_idx" ON "QuoteMessage"("clientId");

ALTER TABLE "QuoteMessage" ADD CONSTRAINT "QuoteMessage_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "QuoteMessage" ADD CONSTRAINT "QuoteMessage_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "QuoteMessage" ADD CONSTRAINT "QuoteMessage_estimateId_fkey" FOREIGN KEY ("estimateId") REFERENCES "Estimate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
