ALTER TABLE "User" ADD COLUMN "canDeleteClients" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "ClientDeletionLog" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "clientName" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClientDeletionLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ClientDeletionLog_companyId_createdAt_idx" ON "ClientDeletionLog"("companyId", "createdAt");
