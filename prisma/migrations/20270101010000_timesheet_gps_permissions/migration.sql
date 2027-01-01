-- AlterTable
ALTER TABLE "Company" ADD COLUMN "requireClockLocation" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "User" ADD COLUMN "canEditTimesheets" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "TimeEntry" ADD COLUMN "clockInLat" DOUBLE PRECISION;
ALTER TABLE "TimeEntry" ADD COLUMN "clockInLng" DOUBLE PRECISION;
ALTER TABLE "TimeEntry" ADD COLUMN "clockInAccuracy" DOUBLE PRECISION;
ALTER TABLE "TimeEntry" ADD COLUMN "clockInCapturedAt" TIMESTAMP(3);
ALTER TABLE "TimeEntry" ADD COLUMN "clockInLocationUnavailable" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "TimeEntry" ADD COLUMN "clockInLocationReason" TEXT NOT NULL DEFAULT '';
ALTER TABLE "TimeEntry" ADD COLUMN "clockOutLat" DOUBLE PRECISION;
ALTER TABLE "TimeEntry" ADD COLUMN "clockOutLng" DOUBLE PRECISION;
ALTER TABLE "TimeEntry" ADD COLUMN "clockOutAccuracy" DOUBLE PRECISION;
ALTER TABLE "TimeEntry" ADD COLUMN "clockOutCapturedAt" TIMESTAMP(3);
ALTER TABLE "TimeEntry" ADD COLUMN "clockOutLocationUnavailable" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "TimeEntry" ADD COLUMN "clockOutLocationReason" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "TimeEntryAudit" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "timeEntryId" TEXT,
    "actorUserId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "before" JSONB NOT NULL,
    "after" JSONB,
    "reason" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimeEntryAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TimeEntryAudit_timeEntryId_createdAt_idx" ON "TimeEntryAudit"("timeEntryId", "createdAt");

-- CreateIndex
CREATE INDEX "TimeEntryAudit_companyId_createdAt_idx" ON "TimeEntryAudit"("companyId", "createdAt");

-- AddForeignKey
ALTER TABLE "TimeEntryAudit" ADD CONSTRAINT "TimeEntryAudit_timeEntryId_fkey" FOREIGN KEY ("timeEntryId") REFERENCES "TimeEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeEntryAudit" ADD CONSTRAINT "TimeEntryAudit_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
