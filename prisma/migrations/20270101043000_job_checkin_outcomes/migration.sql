-- CreateEnum
CREATE TYPE "FieldCheckInOutcome" AS ENUM ('COMPLETED', 'RETURN_TRIP_NEEDED', 'QUOTE_NEEDED');

-- AlterTable
ALTER TABLE "Company" ADD COLUMN "requireClockInBeforeJobCheckIn" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Job" ADD COLUMN "lastFieldOutcome" "FieldCheckInOutcome";
ALTER TABLE "Job" ADD COLUMN "returnTripNeeded" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Request" ADD COLUMN "lastFieldOutcome" "FieldCheckInOutcome";

-- AlterTable
ALTER TABLE "FieldCheckIn" ADD COLUMN "outcome" "FieldCheckInOutcome";
ALTER TABLE "FieldCheckIn" ADD COLUMN "checkInLat" DOUBLE PRECISION;
ALTER TABLE "FieldCheckIn" ADD COLUMN "checkInLng" DOUBLE PRECISION;
ALTER TABLE "FieldCheckIn" ADD COLUMN "checkInAccuracy" DOUBLE PRECISION;
ALTER TABLE "FieldCheckIn" ADD COLUMN "checkInCapturedAt" TIMESTAMP(3);
ALTER TABLE "FieldCheckIn" ADD COLUMN "checkInLocationUnavailable" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "FieldCheckIn" ADD COLUMN "checkInLocationReason" TEXT NOT NULL DEFAULT '';
ALTER TABLE "FieldCheckIn" ADD COLUMN "checkOutLat" DOUBLE PRECISION;
ALTER TABLE "FieldCheckIn" ADD COLUMN "checkOutLng" DOUBLE PRECISION;
ALTER TABLE "FieldCheckIn" ADD COLUMN "checkOutAccuracy" DOUBLE PRECISION;
ALTER TABLE "FieldCheckIn" ADD COLUMN "checkOutCapturedAt" TIMESTAMP(3);
ALTER TABLE "FieldCheckIn" ADD COLUMN "checkOutLocationUnavailable" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "FieldCheckIn" ADD COLUMN "checkOutLocationReason" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "FieldCheckInAudit" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "fieldCheckInId" TEXT,
    "actorUserId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "before" JSONB NOT NULL,
    "after" JSONB,
    "reason" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FieldCheckInAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FieldCheckIn_companyId_checkInAt_idx" ON "FieldCheckIn"("companyId", "checkInAt");

-- CreateIndex
CREATE INDEX "FieldCheckInAudit_fieldCheckInId_createdAt_idx" ON "FieldCheckInAudit"("fieldCheckInId", "createdAt");

-- CreateIndex
CREATE INDEX "FieldCheckInAudit_companyId_createdAt_idx" ON "FieldCheckInAudit"("companyId", "createdAt");

-- AddForeignKey
ALTER TABLE "FieldCheckInAudit" ADD CONSTRAINT "FieldCheckInAudit_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldCheckInAudit" ADD CONSTRAINT "FieldCheckInAudit_fieldCheckInId_fkey" FOREIGN KEY ("fieldCheckInId") REFERENCES "FieldCheckIn"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldCheckInAudit" ADD CONSTRAINT "FieldCheckInAudit_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
