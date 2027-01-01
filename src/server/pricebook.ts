import type { PricebookKind } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AuthError, assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { priceFromCost } from "@/lib/pricebook-math";
import { requireActiveCompany } from "@/server/scope";

function assertPricebook(viewer: Viewer) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "pricebook.manage");
  if (viewer.role === "TECHNICIAN") throw new AuthError("Technicians cannot open the pricing guide.");
  return companyId;
}

export async function listPricebook(viewer: Viewer, kind?: PricebookKind) {
  const companyId = assertPricebook(viewer);
  return prisma.pricebookItem.findMany({
    where: { companyId, ...(kind ? { kind } : {}) },
    orderBy: { name: "asc" },
  });
}

export async function savePricebookItem(
  viewer: Viewer,
  input: {
    id?: string;
    kind: PricebookKind;
    name: string;
    description?: string;
    unitCostCents: number;
    markupPercent: number;
    unitPriceCents?: number | null;
    taxable?: boolean;
    archived?: boolean;
  },
) {
  const companyId = assertPricebook(viewer);
  await requireActiveCompany(companyId, viewer);
  const name = input.name.trim();
  if (name.length < 1) throw new AuthError("Name the pricing guide item.");
  const overridden = input.unitPriceCents != null;
  const unitPriceCents = overridden ? Math.max(0, Math.round(input.unitPriceCents!)) : priceFromCost(input.unitCostCents, input.markupPercent);
  const data = {
    kind: input.kind,
    name,
    description: input.description?.trim() ?? "",
    unitCostCents: Math.max(0, Math.round(input.unitCostCents)),
    markupPercent: input.markupPercent,
    unitPriceCents,
    priceOverridden: overridden,
    taxable: input.taxable !== false,
    archived: input.archived === true,
  };
  if (input.id) {
    const existing = await prisma.pricebookItem.findFirst({ where: { id: input.id, companyId } });
    if (!existing) throw new AuthError("That pricing guide item is not in your company.");
    return prisma.pricebookItem.update({ where: { id: input.id }, data });
  }
  return prisma.pricebookItem.create({ data: { ...data, companyId } });
}

export async function listPresets(viewer: Viewer) {
  const companyId = assertPricebook(viewer);
  return prisma.servicePreset.findMany({
    where: { companyId },
    include: { items: { orderBy: { sortOrder: "asc" } } },
    orderBy: { name: "asc" },
  });
}

export async function savePreset(
  viewer: Viewer,
  input: {
    id?: string;
    name: string;
    title: string;
    description?: string;
    items: { pricebookItemId?: string | null; name: string; description?: string; quantity: number; unitPriceCents: number }[];
  },
) {
  const companyId = assertPricebook(viewer);
  await requireActiveCompany(companyId, viewer);
  const name = input.name.trim();
  if (!name) throw new AuthError("Name the preset service.");
  const items = input.items
    .filter((item) => item.name.trim())
    .map((item, sortOrder) => ({
      pricebookItemId: item.pricebookItemId || null,
      name: item.name.trim(),
      description: item.description?.trim() ?? "",
      quantity: item.quantity || 1,
      unitPriceCents: Math.round(item.unitPriceCents),
      sortOrder,
    }));
  if (input.id) {
    const existing = await prisma.servicePreset.findFirst({ where: { id: input.id, companyId } });
    if (!existing) throw new AuthError("That preset is not in your company.");
    await prisma.servicePresetItem.deleteMany({ where: { presetId: input.id } });
    return prisma.servicePreset.update({
      where: { id: input.id },
      data: { name, title: input.title.trim() || name, description: input.description?.trim() ?? "", items: { create: items } },
      include: { items: true },
    });
  }
  return prisma.servicePreset.create({
    data: { companyId, name, title: input.title.trim() || name, description: input.description?.trim() ?? "", items: { create: items } },
    include: { items: true },
  });
}

export function pricebookCsv(items: { kind: string; name: string; description: string; unitCostCents: number; markupPercent: unknown; unitPriceCents: number; taxable: boolean; archived: boolean }[]) {
  const header = "kind,name,description,unitCost,markupPercent,unitPrice,taxable,archived";
  const rows = items.map((item) =>
    [item.kind, item.name, item.description, (item.unitCostCents / 100).toFixed(2), String(item.markupPercent), (item.unitPriceCents / 100).toFixed(2), item.taxable ? "yes" : "no", item.archived ? "yes" : "no"]
      .map((value) => `"${String(value).replaceAll('"', '""')}"`)
      .join(","),
  );
  return [header, ...rows].join("\n");
}

export async function importPricebookCsv(viewer: Viewer, csv: string) {
  const lines = csv.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const body = lines[0]?.toLowerCase().includes("kind") ? lines.slice(1) : lines;
  let count = 0;
  for (const line of body) {
    const cols = line.match(/("([^"]|"")*"|[^,]+)/g)?.map((value) => value.replace(/^"|"$/g, "").replaceAll('""', '"')) ?? [];
    const kind = cols[0]?.toUpperCase();
    if (kind !== "SERVICE" && kind !== "MATERIAL" && kind !== "LABOR") continue;
    const unitCostCents = Math.round((Number(cols[3]) || 0) * 100);
    const markupPercent = Number(cols[4]) || 0;
    const unitPrice = cols[5] ? Math.round((Number(cols[5]) || 0) * 100) : null;
    await savePricebookItem(viewer, {
      kind,
      name: cols[1] || "Item",
      description: cols[2] || "",
      unitCostCents,
      markupPercent,
      unitPriceCents: unitPrice,
      taxable: cols[6] !== "no",
      archived: cols[7] === "yes",
    });
    count += 1;
  }
  return count;
}
