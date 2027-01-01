ALTER TABLE "Company" ALTER COLUMN "estimateSeq" SET DEFAULT 0;
ALTER TABLE "Company" ALTER COLUMN "invoiceSeq" SET DEFAULT 0;
ALTER TABLE "Company" ALTER COLUMN "jobSeq" SET DEFAULT 0;
ALTER TABLE "Company" ALTER COLUMN "requestSeq" SET DEFAULT 0;
ALTER TABLE "Company" ADD COLUMN "estimatePrefix" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "invoicePrefix" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "jobPrefix" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Company" ADD COLUMN "requestPrefix" TEXT NOT NULL DEFAULT '';

-- Keep the familiar prefixes for companies that already use them.
UPDATE "Company" SET "estimatePrefix" = 'EST' WHERE EXISTS (SELECT 1 FROM "Estimate" WHERE "Estimate"."companyId" = "Company"."id" AND "Estimate"."number" LIKE 'EST-%');
UPDATE "Company" SET "invoicePrefix" = 'INV' WHERE EXISTS (SELECT 1 FROM "Invoice" WHERE "Invoice"."companyId" = "Company"."id" AND "Invoice"."number" LIKE 'INV-%');
UPDATE "Company" SET "jobPrefix" = 'JOB' WHERE EXISTS (SELECT 1 FROM "Job" WHERE "Job"."companyId" = "Company"."id" AND "Job"."number" LIKE 'JOB-%');
UPDATE "Company" SET "requestPrefix" = 'REQ' WHERE EXISTS (SELECT 1 FROM "Request" WHERE "Request"."companyId" = "Company"."id" AND "Request"."number" LIKE 'REQ-%');

-- Counters become the highest numeric suffix already used, without lowering a higher stored counter.
UPDATE "Company" c SET "estimateSeq" = GREATEST(c."estimateSeq", COALESCE((
  SELECT MAX(NULLIF(regexp_replace("number", '^.*?(\d+)$', '\1'), "number")::int) FROM "Estimate" e WHERE e."companyId" = c."id" AND "number" ~ '\d+$'
), 0));
UPDATE "Company" c SET "invoiceSeq" = GREATEST(c."invoiceSeq", COALESCE((
  SELECT MAX(NULLIF(regexp_replace("number", '^.*?(\d+)$', '\1'), "number")::int) FROM "Invoice" i WHERE i."companyId" = c."id" AND "number" ~ '\d+$'
), 0));
UPDATE "Company" c SET "jobSeq" = GREATEST(c."jobSeq", COALESCE((
  SELECT MAX(NULLIF(regexp_replace("number", '^.*?(\d+)$', '\1'), "number")::int) FROM "Job" j WHERE j."companyId" = c."id" AND "number" ~ '\d+$'
), 0));
UPDATE "Company" c SET "requestSeq" = GREATEST(c."requestSeq", COALESCE((
  SELECT MAX(NULLIF(regexp_replace("number", '^.*?(\d+)$', '\1'), "number")::int) FROM "Request" r WHERE r."companyId" = c."id" AND "number" ~ '\d+$'
), 0));
