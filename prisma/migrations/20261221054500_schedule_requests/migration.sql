-- AlterTable
ALTER TABLE "Visit" ALTER COLUMN "jobId" DROP NOT NULL;
ALTER TABLE "Visit" ALTER COLUMN "technicianId" DROP NOT NULL;
ALTER TABLE "Visit" ADD COLUMN "requestId" TEXT;

-- CreateIndex
CREATE INDEX "Visit_requestId_idx" ON "Visit"("requestId");

-- AddForeignKey
ALTER TABLE "Visit" ADD CONSTRAINT "Visit_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "Request"("id") ON DELETE SET NULL ON UPDATE CASCADE;
