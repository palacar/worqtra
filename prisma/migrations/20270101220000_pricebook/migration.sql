CREATE TYPE "PricebookKind" AS ENUM ('SERVICE', 'MATERIAL', 'LABOR');

CREATE TABLE "PricebookItem" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "kind" "PricebookKind" NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "unitCostCents" INTEGER NOT NULL DEFAULT 0,
    "markupPercent" DECIMAL(8,3) NOT NULL DEFAULT 0,
    "unitPriceCents" INTEGER NOT NULL DEFAULT 0,
    "priceOverridden" BOOLEAN NOT NULL DEFAULT false,
    "taxable" BOOLEAN NOT NULL DEFAULT true,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PricebookItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ServicePreset" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ServicePreset_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ServicePresetItem" (
    "id" TEXT NOT NULL,
    "presetId" TEXT NOT NULL,
    "pricebookItemId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "quantity" DECIMAL(10,2) NOT NULL,
    "unitPriceCents" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    CONSTRAINT "ServicePresetItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PricebookItem_companyId_kind_archived_idx" ON "PricebookItem"("companyId", "kind", "archived");
CREATE INDEX "ServicePreset_companyId_idx" ON "ServicePreset"("companyId");
CREATE INDEX "ServicePresetItem_presetId_idx" ON "ServicePresetItem"("presetId");

ALTER TABLE "PricebookItem" ADD CONSTRAINT "PricebookItem_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ServicePreset" ADD CONSTRAINT "ServicePreset_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ServicePresetItem" ADD CONSTRAINT "ServicePresetItem_presetId_fkey" FOREIGN KEY ("presetId") REFERENCES "ServicePreset"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ServicePresetItem" ADD CONSTRAINT "ServicePresetItem_pricebookItemId_fkey" FOREIGN KEY ("pricebookItemId") REFERENCES "PricebookItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
