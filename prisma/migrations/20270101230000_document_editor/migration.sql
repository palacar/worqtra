ALTER TABLE "Company" ADD COLUMN "estimateDisclaimer" TEXT NOT NULL DEFAULT 'This quote is valid for 30 days from the date issued. After that period, prices and availability may be subject to change.';
ALTER TABLE "Company" ADD COLUMN "invoiceDisclaimer" TEXT NOT NULL DEFAULT 'This quote is valid for 30 days from the date issued. After that period, prices and availability may be subject to change.';
ALTER TABLE "Company" ADD COLUMN "jobDisclaimer" TEXT NOT NULL DEFAULT '';

ALTER TABLE "Estimate" ADD COLUMN "clientMessage" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Estimate" ADD COLUMN "hideQty" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Estimate" ADD COLUMN "hideUnitPrice" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Estimate" ADD COLUMN "hideLineTotal" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Estimate" ADD COLUMN "hideTotals" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Estimate" ADD COLUMN "depositType" TEXT NOT NULL DEFAULT 'NONE';
ALTER TABLE "Estimate" ADD COLUMN "depositCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Estimate" ADD COLUMN "depositPercent" DECIMAL(6,3) NOT NULL DEFAULT 0;
ALTER TABLE "EstimateLine" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'ITEM';

ALTER TABLE "Invoice" ADD COLUMN "clientMessage" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Invoice" ADD COLUMN "hideQty" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Invoice" ADD COLUMN "hideUnitPrice" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Invoice" ADD COLUMN "hideLineTotal" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Invoice" ADD COLUMN "hideTotals" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Invoice" ADD COLUMN "depositType" TEXT NOT NULL DEFAULT 'NONE';
ALTER TABLE "Invoice" ADD COLUMN "depositCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Invoice" ADD COLUMN "depositPercent" DECIMAL(6,3) NOT NULL DEFAULT 0;
ALTER TABLE "InvoiceLine" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'ITEM';

ALTER TABLE "Job" ADD COLUMN "clientMessage" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Job" ADD COLUMN "terms" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Job" ADD COLUMN "hideQty" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Job" ADD COLUMN "hideUnitPrice" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Job" ADD COLUMN "hideLineTotal" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Job" ADD COLUMN "hideTotals" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "JobLine" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "details" TEXT,
    "quantity" DECIMAL(10,2) NOT NULL,
    "unitPriceCents" INTEGER NOT NULL,
    "taxable" BOOLEAN NOT NULL DEFAULT true,
    "kind" TEXT NOT NULL DEFAULT 'ITEM',
    "sortOrder" INTEGER NOT NULL,
    CONSTRAINT "JobLine_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DocumentImage" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "documentType" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "lineId" TEXT,
    "storageKey" TEXT NOT NULL,
    "caption" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DocumentImage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "JobLine_jobId_idx" ON "JobLine"("jobId");
CREATE INDEX "DocumentImage_companyId_documentType_documentId_idx" ON "DocumentImage"("companyId", "documentType", "documentId");
ALTER TABLE "JobLine" ADD CONSTRAINT "JobLine_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DocumentImage" ADD CONSTRAINT "DocumentImage_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
