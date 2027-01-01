ALTER TABLE "Company" ADD COLUMN "defaultPaymentTerms" TEXT NOT NULL DEFAULT 'NET_30';

ALTER TABLE "Client" ADD COLUMN "archived" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Client" ADD COLUMN "paymentTerms" TEXT;

ALTER TABLE "Estimate" ADD COLUMN "salespersonId" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "paymentTerms" TEXT NOT NULL DEFAULT 'NET_30';
ALTER TABLE "Invoice" ADD COLUMN "salespersonId" TEXT;

CREATE TABLE "ClientFile" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClientFile_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DocumentFieldDef" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "appliesTo" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DocumentFieldDef_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DocumentFieldValue" (
    "id" TEXT NOT NULL,
    "fieldId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "value" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "DocumentFieldValue_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ClientFile_clientId_createdAt_idx" ON "ClientFile"("clientId", "createdAt");
CREATE INDEX "DocumentFieldDef_companyId_appliesTo_idx" ON "DocumentFieldDef"("companyId", "appliesTo");
CREATE UNIQUE INDEX "DocumentFieldValue_fieldId_documentId_key" ON "DocumentFieldValue"("fieldId", "documentId");
CREATE INDEX "DocumentFieldValue_documentId_idx" ON "DocumentFieldValue"("documentId");

ALTER TABLE "ClientFile" ADD CONSTRAINT "ClientFile_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DocumentFieldDef" ADD CONSTRAINT "DocumentFieldDef_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DocumentFieldValue" ADD CONSTRAINT "DocumentFieldValue_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "DocumentFieldDef"("id") ON DELETE CASCADE ON UPDATE CASCADE;
