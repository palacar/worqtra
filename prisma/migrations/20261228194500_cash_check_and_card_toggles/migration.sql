-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'ZELLE';
ALTER TYPE "PaymentMethod" ADD VALUE 'VENMO';
ALTER TYPE "PaymentMethod" ADD VALUE 'CASH_APP';
ALTER TYPE "PaymentMethod" ADD VALUE 'PAYPAL';

-- AlterTable
ALTER TABLE "Company" ADD COLUMN "acceptCash" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Company" ADD COLUMN "acceptCheck" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Company" ADD COLUMN "checkPayableTo" TEXT;

-- AlterTable
ALTER TABLE "Client" ADD COLUMN "allowCardPayments" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN "allowCardPayments" BOOLEAN NOT NULL DEFAULT true;
