import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { saveClient } from "../src/server/clients";
import { saveInvoice } from "../src/server/invoices";
import { nextNumber } from "../src/server/numbers";
import { todayKey, addDateKey } from "../src/lib/dates";

const tag = `nums-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, companyId: string, name: string): Viewer {
  return { userId, role: "ADMIN", companyId, name, email: `${name}@${tag}.test` };
}

let adminA: Viewer;
let adminB: Viewer;
let clientA = "";
let clientB = "";

before(async () => {
  const passwordHash = await hash("nums-pass", 4);
  const companyA = await prisma.company.create({
    data: { name: `Nums A ${tag}`, slug: `nums-a-${tag}`, email: `a@${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  const companyB = await prisma.company.create({
    data: { name: `Nums B ${tag}`, slug: `nums-b-${tag}`, email: `b@${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(companyA.id, companyB.id);
  const userA = await prisma.user.create({ data: { companyId: companyA.id, name: "Ada", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" } });
  const userB = await prisma.user.create({ data: { companyId: companyB.id, name: "Bea", email: `bea@${tag}.test`, passwordHash, role: "ADMIN" } });
  adminA = viewer(userA.id, companyA.id, "Ada");
  adminB = viewer(userB.id, companyB.id, "Bea");
  const a = await saveClient(adminA, { name: "Alpha Client", email: "", phone: "", notes: "" });
  const b = await saveClient(adminB, { name: "Beta Client", email: "", phone: "", notes: "" });
  assert.ok(a && b);
  clientA = a.id;
  clientB = b.id;
});

after(async () => {
  await prisma.invoiceLine.deleteMany({ where: { invoice: { companyId: { in: companyIds } } } });
  await prisma.invoice.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.clientContact.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

function invoiceInput(clientId: string, title: string) {
  return {
    clientId,
    title,
    issueDate: todayKey(),
    dueDate: addDateKey(todayKey(), 30),
    taxPercent: 0,
    discountType: "NONE" as const,
    notes: "",
    terms: "",
    internalNote: "",
    lines: [{ description: "Labor", quantity: 1, unitPriceCents: 1000, taxable: false }],
  };
}

describe("document number counters", () => {
  it("starts a new company at 1 and isolates companies", async () => {
    const first = await saveInvoice(adminA, invoiceInput(clientA, "First"));
    const other = await saveInvoice(adminB, invoiceInput(clientB, "Other"));
    assert.equal(first?.number, "1");
    assert.equal(other?.number, "1");
  });

  it("uses 101 after an invoice is edited to 100, and does not lower the counter", async () => {
    const invoice = await prisma.invoice.findFirstOrThrow({ where: { companyId: adminA.companyId!, number: "1" } });
    const edited = await saveInvoice(adminA, { ...invoiceInput(clientA, "Renumbered"), number: "100" }, invoice.id);
    assert.equal(edited?.number, "100");
    const next = await saveInvoice(adminA, invoiceInput(clientA, "After bump"));
    assert.equal(next?.number, "101");
    await saveInvoice(adminA, { ...invoiceInput(clientA, "Lower"), number: "40" }, next!.id);
    const afterLower = await saveInvoice(adminA, invoiceInput(clientA, "Still climbs"));
    assert.equal(afterLower?.number, "102");
  });

  it("rejects a duplicate number and allocates unique numbers under concurrency", async () => {
    const current = await prisma.invoice.findFirstOrThrow({ where: { companyId: adminA.companyId!, number: "102" } });
    await assert.rejects(() => saveInvoice(adminA, { ...invoiceInput(clientA, "Dup"), number: "100" }, current.id), /Number already in use/);
    const allocated = await Promise.all([
      nextNumber(adminA.companyId!, "invoice"),
      nextNumber(adminA.companyId!, "invoice"),
      nextNumber(adminA.companyId!, "invoice"),
    ]);
    assert.equal(new Set(allocated).size, 3);
  });
});
