-- AlterTable
ALTER TABLE "Company" ADD COLUMN "quoteFollowUpEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Company" ADD COLUMN "invoiceFollowUpEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Company" ADD COLUMN "visitReminderEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Company" ADD COLUMN "jobClosureFollowUpEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Company" ADD COLUMN "quoteFollowUpDays" INTEGER[] DEFAULT ARRAY[3, 7, 14]::INTEGER[];
ALTER TABLE "Company" ADD COLUMN "invoiceFollowUpDays" INTEGER[] DEFAULT ARRAY[3, 7, 14]::INTEGER[];

-- AlterTable
ALTER TABLE "Client" ADD COLUMN "firstName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Client" ADD COLUMN "lastName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Client" ADD COLUMN "useCompanyNameAsPrimary" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Client" ADD COLUMN "phoneType" TEXT NOT NULL DEFAULT 'MOBILE';
ALTER TABLE "Client" ADD COLUMN "leadSource" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Client" ADD COLUMN "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Client" ADD COLUMN "billingSameAsProperty" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Client" ADD COLUMN "billingLine1" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Client" ADD COLUMN "billingLine2" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Client" ADD COLUMN "billingCity" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Client" ADD COLUMN "billingState" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Client" ADD COLUMN "billingPostalCode" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Client" ADD COLUMN "quoteFollowUpEnabled" BOOLEAN;
ALTER TABLE "Client" ADD COLUMN "invoiceFollowUpEnabled" BOOLEAN;
ALTER TABLE "Client" ADD COLUMN "visitReminderEnabled" BOOLEAN;
ALTER TABLE "Client" ADD COLUMN "jobClosureFollowUpEnabled" BOOLEAN;
ALTER TABLE "Client" ADD COLUMN "quoteFollowUpDays" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
ALTER TABLE "Client" ADD COLUMN "invoiceFollowUpDays" INTEGER[] DEFAULT ARRAY[]::INTEGER[];

-- AlterTable
ALTER TABLE "Property" ADD COLUMN "unit" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Property" ADD COLUMN "accessNotes" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "ClientContact" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "firstName" TEXT NOT NULL DEFAULT '',
    "lastName" TEXT NOT NULL DEFAULT '',
    "roleTitle" TEXT NOT NULL DEFAULT '',
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientContact_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClientContactEmail" (
    "id" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "label" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "ClientContactEmail_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClientContactPhone" (
    "id" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'MOBILE',

    CONSTRAINT "ClientContactPhone_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClientCustomField" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "ClientCustomField_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClientFollowUpSend" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "dayOffset" INTEGER NOT NULL DEFAULT 0,
    "toEmail" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClientFollowUpSend_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ClientContact_clientId_isPrimary_idx" ON "ClientContact"("clientId", "isPrimary");
CREATE INDEX "ClientContact_companyId_idx" ON "ClientContact"("companyId");
CREATE INDEX "ClientContactEmail_contactId_idx" ON "ClientContactEmail"("contactId");
CREATE INDEX "ClientContactPhone_contactId_idx" ON "ClientContactPhone"("contactId");
CREATE INDEX "ClientCustomField_clientId_idx" ON "ClientCustomField"("clientId");
CREATE UNIQUE INDEX "ClientFollowUpSend_kind_documentId_dayOffset_toEmail_key" ON "ClientFollowUpSend"("kind", "documentId", "dayOffset", "toEmail");
CREATE INDEX "ClientFollowUpSend_companyId_createdAt_idx" ON "ClientFollowUpSend"("companyId", "createdAt");

ALTER TABLE "ClientContact" ADD CONSTRAINT "ClientContact_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ClientContactEmail" ADD CONSTRAINT "ClientContactEmail_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "ClientContact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ClientContactPhone" ADD CONSTRAINT "ClientContactPhone_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "ClientContact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ClientCustomField" ADD CONSTRAINT "ClientCustomField_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ClientFollowUpSend" ADD CONSTRAINT "ClientFollowUpSend_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ClientFollowUpSend" ADD CONSTRAINT "ClientFollowUpSend_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill identity from the existing display name. Keep name, email, phone, and notes.
UPDATE "Client"
SET
  "firstName" = CASE
    WHEN position(' ' in trim("name")) = 0 THEN trim("name")
    ELSE split_part(trim("name"), ' ', 1)
  END,
  "lastName" = CASE
    WHEN position(' ' in trim("name")) = 0 THEN ''
    ELSE trim(substr(trim("name"), position(' ' in trim("name")) + 1))
  END,
  "useCompanyNameAsPrimary" = ("companyName" <> '' AND lower(trim("name")) = lower(trim("companyName")));

-- Primary contact from the existing client name, email, and phone.
INSERT INTO "ClientContact" ("id", "companyId", "clientId", "firstName", "lastName", "roleTitle", "isPrimary", "createdAt", "updatedAt")
SELECT
  'ctc_' || "id",
  "companyId",
  "id",
  "firstName",
  "lastName",
  '',
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "Client";

INSERT INTO "ClientContactEmail" ("id", "contactId", "email", "label")
SELECT 'cte_' || "id", 'ctc_' || "id", "email", ''
FROM "Client"
WHERE "email" <> '';

INSERT INTO "ClientContactPhone" ("id", "contactId", "phone", "type")
SELECT 'ctp_' || "id", 'ctc_' || "id", "phone", 'MOBILE'
FROM "Client"
WHERE "phone" <> '';

-- Billing starts as the first property when one exists.
UPDATE "Client" AS c
SET
  "billingSameAsProperty" = true,
  "billingLine1" = p."line1",
  "billingLine2" = p."line2",
  "billingCity" = p."city",
  "billingState" = p."state",
  "billingPostalCode" = p."postalCode"
FROM (
  SELECT DISTINCT ON ("clientId") "clientId", "line1", "line2", "city", "state", "postalCode"
  FROM "Property"
  ORDER BY "clientId", "createdAt" ASC
) AS p
WHERE c."id" = p."clientId";
