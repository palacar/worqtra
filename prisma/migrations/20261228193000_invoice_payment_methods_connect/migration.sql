-- AlterTable
ALTER TABLE "Company" ADD COLUMN "paypalLink" TEXT;
ALTER TABLE "Company" ADD COLUMN "venmoHandle" TEXT;
ALTER TABLE "Company" ADD COLUMN "cashAppTag" TEXT;
ALTER TABLE "Company" ADD COLUMN "zelleInfo" TEXT;
ALTER TABLE "Company" ADD COLUMN "paymentInstructions" TEXT;
ALTER TABLE "Company" ADD COLUMN "stripeConnectAccountId" TEXT;
ALTER TABLE "Company" ADD COLUMN "stripeConnectStatus" TEXT NOT NULL DEFAULT 'NOT_CONNECTED';
ALTER TABLE "Company" ADD COLUMN "stripeConnectChargesEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Company" ADD COLUMN "stripeConnectPayoutsEnabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN "paidAt" TIMESTAMP(3);
ALTER TABLE "Invoice" ADD COLUMN "platformFeeCents" INTEGER;
ALTER TABLE "Invoice" ADD COLUMN "stripeCheckoutSessionId" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "stripePaymentIntentId" TEXT;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN "platformFeeCents" INTEGER;
ALTER TABLE "Payment" ADD COLUMN "stripeCheckoutSessionId" TEXT;
ALTER TABLE "Payment" ADD COLUMN "stripePaymentIntentId" TEXT;

-- CreateTable
CREATE TABLE "PlatformSetting" (
    "id" TEXT NOT NULL DEFAULT 'platform',
    "invoicePlatformFeeBps" INTEGER NOT NULL DEFAULT 100,
    "invoicePlatformFeeFlatCents" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSetting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_stripeCheckoutSessionId_key" ON "Invoice"("stripeCheckoutSessionId");

INSERT INTO "PlatformSetting" ("id", "invoicePlatformFeeBps", "invoicePlatformFeeFlatCents", "updatedAt")
VALUES ('platform', 100, 0, CURRENT_TIMESTAMP);
