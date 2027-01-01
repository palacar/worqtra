import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { can, technicianForbiddenPath } from "../src/lib/permissions";
import { navFor } from "../src/lib/nav";
import { priceFromCost } from "../src/lib/pricebook-math";
import { importPricebookCsv, listPricebook, pricebookCsv, savePreset, savePricebookItem } from "../src/server/pricebook";

const tag = `book-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

let admin: Viewer;
let tech: Viewer;

before(async () => {
  const passwordHash = await hash("book-test", 4);
  const company = await prisma.company.create({
    data: { name: `Book ${tag}`, slug: `book-${tag}`, email: `office@${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(company.id);
  await prisma.user.create({
    data: { id: `${tag}-admin`, companyId: company.id, name: "Ada", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
  });
  admin = viewer(`${tag}-admin`, "ADMIN", company.id, "Ada");
  tech = viewer(`${tag}-tech`, "TECHNICIAN", company.id, "Theo");
});

after(async () => {
  await prisma.servicePresetItem.deleteMany({ where: { preset: { companyId: { in: companyIds } } } });
  await prisma.servicePreset.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.pricebookItem.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("pricebook", () => {
  it("computes markup, builds a preset, and stays hidden from technicians", async () => {
    assert.equal(priceFromCost(4000, 25), 5000);
    assert.equal(can("TECHNICIAN", "pricebook.manage"), false);
    assert.equal(technicianForbiddenPath("/pricebook"), true);
    assert.equal(technicianForbiddenPath("/pricing-guide"), true);
    assert.equal(navFor("ADMIN").find((item) => item.href === "/pricing-guide")?.label, "Pricing Guide");
    assert.equal(navFor("MANAGER", "es").find((item) => item.href === "/pricing-guide")?.label, "Guía de precios");
    assert.equal(navFor("ADMIN").some((item) => item.label === "Pricebook" || item.href === "/pricebook"), false);
    assert.equal(navFor("ADMIN").some((item) => item.href === "/forms" || item.href === "/team" || item.label === "Forms" || item.label === "Team"), false);
    assert.equal(navFor("MANAGER").some((item) => item.href === "/settings"), true);
    assert.equal(navFor("ADMIN", "es").find((item) => item.href === "/settings")?.label, "Configuración");
    const labor = await savePricebookItem(admin, {
      kind: "LABOR",
      name: "Electric water heater replacement – Labor",
      unitCostCents: 4000,
      markupPercent: 25,
    });
    assert.equal(labor.unitPriceCents, 5000);
    const materials = await savePricebookItem(admin, {
      kind: "MATERIAL",
      name: "Electric water heater replacement – Materials",
      unitCostCents: 5000,
      markupPercent: 0,
      unitPriceCents: 5000,
    });
    const preset = await savePreset(admin, {
      name: "Electric water heater replacement",
      title: "Electric water heater replacement",
      description: "Replace the electric water heater.",
      items: [
        { pricebookItemId: labor.id, name: labor.name, quantity: 1, unitPriceCents: labor.unitPriceCents },
        { pricebookItemId: materials.id, name: materials.name, quantity: 1, unitPriceCents: materials.unitPriceCents },
      ],
    });
    assert.equal(preset.items.reduce((sum, item) => sum + item.unitPriceCents, 0), 10000);
    const csv = pricebookCsv(await listPricebook(admin));
    assert.match(csv, /Electric water heater replacement/);
    const imported = await importPricebookCsv(admin, "kind,name,description,unitCost,markupPercent,unitPrice,taxable,archived\nSERVICE,Drain cleaning,Clear a drain,40,25,,yes,no");
    assert.equal(imported, 1);
    await assert.rejects(() => listPricebook(tech), /role cannot|Technicians/);
  });
});
