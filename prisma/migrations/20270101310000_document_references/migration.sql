ALTER TABLE "Estimate" ADD COLUMN "clientWorkOrder" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Job" ADD COLUMN "clientWorkOrder" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Invoice" ADD COLUMN "clientWorkOrder" TEXT NOT NULL DEFAULT '';
ALTER TABLE "DocumentFieldDef" ADD COLUMN "documentId" TEXT;
CREATE INDEX "DocumentFieldDef_documentId_idx" ON "DocumentFieldDef"("documentId");
