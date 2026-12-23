-- CreateEnum
CREATE TYPE "PromoDurationType" AS ENUM ('FIRST_MONTH', 'REPEATING', 'FOREVER');

-- AlterTable
ALTER TABLE "Company" ADD COLUMN "comped" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Company" ADD COLUMN "promoCodeId" TEXT;
ALTER TABLE "Company" ADD COLUMN "promoPercentOff" INTEGER;
ALTER TABLE "Company" ADD COLUMN "promoDurationType" "PromoDurationType";
ALTER TABLE "Company" ADD COLUMN "promoDurationMonths" INTEGER;
ALTER TABLE "Company" ADD COLUMN "promoEndsAt" TIMESTAMP(3);
ALTER TABLE "Company" ADD COLUMN "promoRevokedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "PromoCode" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "percentOff" INTEGER NOT NULL,
    "durationType" "PromoDurationType" NOT NULL,
    "durationMonths" INTEGER,
    "maxRedemptions" INTEGER,
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "stripeCouponId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PromoCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PromoRedemption" (
    "id" TEXT NOT NULL,
    "promoCodeId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "redeemedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "PromoRedemption_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PromoCode_code_key" ON "PromoCode"("code");

-- CreateIndex
CREATE UNIQUE INDEX "PromoRedemption_companyId_key" ON "PromoRedemption"("companyId");

-- CreateIndex
CREATE INDEX "PromoRedemption_promoCodeId_idx" ON "PromoRedemption"("promoCodeId");

-- AddForeignKey
ALTER TABLE "Company" ADD CONSTRAINT "Company_promoCodeId_fkey" FOREIGN KEY ("promoCodeId") REFERENCES "PromoCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromoRedemption" ADD CONSTRAINT "PromoRedemption_promoCodeId_fkey" FOREIGN KEY ("promoCodeId") REFERENCES "PromoCode"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromoRedemption" ADD CONSTRAINT "PromoRedemption_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
