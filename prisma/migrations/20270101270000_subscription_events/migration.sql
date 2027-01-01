CREATE TYPE "SubscriptionEventType" AS ENUM ('CREATED', 'UPGRADED', 'DOWNGRADED', 'CANCELLED', 'REACTIVATED', 'COMPED');

CREATE TABLE "subscription_events" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "type" "SubscriptionEventType" NOT NULL,
    "oldPlan" "Plan",
    "newPlan" "Plan",
    "amountCents" INTEGER NOT NULL DEFAULT 0,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "subscription_events_companyId_at_idx" ON "subscription_events"("companyId", "at");
CREATE INDEX "subscription_events_at_idx" ON "subscription_events"("at");

ALTER TABLE "subscription_events" ADD CONSTRAINT "subscription_events_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "subscription_events" ("id", "companyId", "type", "oldPlan", "newPlan", "amountCents", "at")
SELECT
  'bf_' || "id",
  "id",
  CASE WHEN "comped" THEN 'COMPED'::"SubscriptionEventType" ELSE 'CREATED'::"SubscriptionEventType" END,
  NULL,
  "plan",
  0,
  "createdAt"
FROM "Company";
