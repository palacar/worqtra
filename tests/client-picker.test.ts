import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { clientMatchesQuery, propertySummary, toClientPickerOption } from "../src/lib/client-picker";
import { addProperty, saveClient } from "../src/server/clients";
import { saveEstimate } from "../src/server/estimates";
import { addDateKey, todayKey } from "../src/lib/dates";

const tag = `pick-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

let admin: Viewer;

before(async () => {
  const passwordHash = await hash("client-picker-test", 4);
  const company = await prisma.company.create({
    data: { name: `Picker ${tag}`, slug: `picker-${tag}`, email: `office@${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(company.id);
  await prisma.user.create({
    data: { id: `${tag}-admin`, companyId: company.id, name: "Ada", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
  });
  admin = viewer(`${tag}-admin`, "ADMIN", company.id, "Ada");
});

after(async () => {
  await prisma.estimateLine.deleteMany({ where: { estimate: { companyId: { in: companyIds } } } });
  await prisma.estimate.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.property.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("quote client picker", () => {
  it("filters clients by name, email, phone, and address and summarizes properties", () => {
    const one = toClientPickerOption({
      id: "1",
      name: "Elena Vasquez",
      email: "elena@example.test",
      phone: "512-555-0100",
      properties: [{ id: "p1", label: "Home", line1: "1842 Maple Ridge Rd", city: "Austin" }],
    });
    const many = toClientPickerOption({
      id: "2",
      name: "David Chen",
      email: "david@example.test",
      phone: "512-555-0199",
      properties: [
        { id: "p2", label: "Home", line1: "90 Barton Springs Rd", city: "Austin" },
        { id: "p3", label: "Office", line1: "100 Congress Ave", city: "Austin" },
        { id: "p4", label: "Shop", line1: "12 Oak St", city: "Austin" },
      ],
    });
    assert.equal(propertySummary(one.properties), "1842 Maple Ridge Rd");
    assert.equal(propertySummary(many.properties.slice(0, 2)), "2 Properties");
    assert.equal(propertySummary(many.properties), "Multiple Properties");
    assert.equal(clientMatchesQuery(one, "vasquez"), true);
    assert.equal(clientMatchesQuery(one, "512-555-0100"), true);
    assert.equal(clientMatchesQuery(one, "maple ridge"), true);
    assert.equal(clientMatchesQuery(one, "david"), false);
  });

  it("creates a client and property, then uses them on a new quote", async () => {
    const client = await saveClient(admin, {
      name: "Quick Create",
      companyName: "Quick Create LLC",
      email: `quick@${tag}.test`,
      phone: "512-555-0144",
    });
    assert.ok(client);
    const property = await addProperty(admin, client.id, {
      line1: "500 Congress Ave",
      city: "Austin",
      state: "TX",
      postalCode: "78701",
    });
    assert.ok(property);
    const quote = await saveEstimate(admin, {
      clientId: client.id,
      propertyId: property.id,
      title: "New quote after create",
      issueDate: todayKey(),
      expiryDate: addDateKey(todayKey(), 14),
      taxPercent: 0,
      discountType: "NONE",
      notes: "",
      terms: "",
      internalNote: "",
      lines: [{ description: "Labor", quantity: 1, unitPriceCents: 10000, taxable: true }],
    });
    assert.equal(quote?.clientId, client.id);
    assert.equal(quote?.propertyId, property.id);

    const health = await fetch("http://127.0.0.1:43123/api/health").catch(() => null);
    if (!health?.ok) assert.fail("The app must be running on port 43123 to verify the Quotes tab.");
    const { SESSION_COOKIE, signSession } = await import("../src/lib/jwt");
    const cookie = `${SESSION_COOKIE}=${await signSession(admin.userId, "ADMIN")}`;
    const quotes = await fetch("http://127.0.0.1:43123/estimates", { headers: { cookie } });
    const quotesHtml = await quotes.text();
    assert.match(quotesHtml, /New Quote/);
    const created = await fetch("http://127.0.0.1:43123/estimates/new", { headers: { cookie } });
    const html = await created.text();
    assert.match(html, /Select a client/);
    const picker = await import("node:fs").then((fs) => fs.readFileSync("src/components/client-picker.tsx", "utf8"));
    assert.match(picker, /\+ Create new client/);
    assert.match(picker, /• Active/);
  });
});
