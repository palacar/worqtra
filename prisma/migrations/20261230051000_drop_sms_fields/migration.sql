-- AlterTable
ALTER TABLE "Company" DROP COLUMN IF EXISTS "autoSmsScheduled";
ALTER TABLE "Company" DROP COLUMN IF EXISTS "autoSmsRescheduled";
ALTER TABLE "Company" DROP COLUMN IF EXISTS "autoSmsCanceled";

-- AlterTable
ALTER TABLE "Client" DROP COLUMN IF EXISTS "smsOptOut";
ALTER TABLE "Client" DROP COLUMN IF EXISTS "smsOptOutAt";
