-- CreateEnum
CREATE TYPE "PromoDiscountType" AS ENUM ('PERCENT', 'FIXED', 'FREE');

-- AlterTable
ALTER TABLE "PromoCode" ADD COLUMN "discountType" "PromoDiscountType" NOT NULL DEFAULT 'PERCENT';
ALTER TABLE "PromoCode" ADD COLUMN "amountOffCents" INTEGER;
ALTER TABLE "PromoCode" ADD COLUMN "appliesToPlan" "Plan";

-- AlterTable
ALTER TABLE "Company" ADD COLUMN "promoDiscountType" "PromoDiscountType";
ALTER TABLE "Company" ADD COLUMN "promoAmountOffCents" INTEGER;
