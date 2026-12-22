import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import { AuthError, type Viewer } from "../src/lib/guards";
import { addDateKey, todayKey } from "../src/lib/dates";
import { quoteOverview } from "../src/lib/quote-overview";
import { saveClient, addProperty } from "../src/server/clients";
import { getEstimate, saveEstimate } from "../src/server/estimates";
import {
  applyQuoteTemplate,
  deleteQuoteTemplate,
  getQuoteTemplate,
  listQuoteTemplates,
  saveEstimateAsTemplate,
  saveQuoteTemplate,
} from "../src/server/quote-templates";

const tag = `qt-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

let adminA: Viewer;
let managerA: Viewer;
let techA: Viewer;
let adminB: Viewer;
let clientId = "";
let propertyId = "";

before(async () => {
  const passwordHash = await hash("quote-template-test", 4);
  const companyA = await prisma.company.create({
    data: { name: `Alpha ${tag}`, slug: `alpha-${tag}`, email: `a@${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  const companyB = await prisma.company.create({
    data: { name: `Beta ${tag}`, slug: `beta-${tag}`, email: `b@${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(companyA.id, companyB.id);
  await prisma.user.createMany({
    data: [
      { id: `${tag}-admin-a`, companyId: companyA.id, name: "Ada", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
      { id: `${tag}-manager-a`, companyId: companyA.id, name: "Mo", email: `mo@${tag}.test`, passwordHash, role: "MANAGER" },
      { id: `${tag}-tech-a`, companyId: companyA.id, name: "Ty", email: `ty@${tag}.test`, passwordHash, role: "TECHNICIAN" },
      { id: `${tag}-admin-b`, companyId: companyB.id, name: "Bea", email: `bea@${tag}.test`, passwordHash, role: "ADMIN" },
    ],
  });
  adminA = viewer(`${tag}-admin-a`, "ADMIN", companyA.id, "Ada");
  managerA = viewer(`${tag}-manager-a`, "MANAGER", companyA.id, "Mo");
  techA = viewer(`${tag}-tech-a`, "TECHNICIAN", companyA.id, "Ty");
  adminB = viewer(`${tag}-admin-b`, "ADMIN", companyB.id, "Bea");
  const client = await saveClient(adminA, { name: "Riley Client", email: `riley@${tag}.test`, phone: "", notes: "" });
  assert.ok(client);
  clientId = client.id;
  const property = await addProperty(adminA, client.id, {
    label: "Home",
    line1: "12 Oak St",
    city: "Austin",
    state: "TX",
    postalCode: "78701",
  });
  assert.ok(property);
  propertyId = property.id;
});

after(async () => {
  await prisma.estimateLine.deleteMany({ where: { estimate: { companyId: { in: companyIds } } } });
  await prisma.estimate.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.quoteTemplateItem.deleteMany({ where: { template: { companyId: { in: companyIds } } } });
  await prisma.quoteTemplate.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.property.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("quote templates and description of work", () => {
  it("saves description of work on a quote", async () => {
    const quote = await saveEstimate(adminA, {
      clientId,
      propertyId,
      title: "Hall bath",
      issueDate: todayKey(),
      expiryDate: addDateKey(todayKey(), 14),
      taxPercent: 0,
      discountType: "NONE",
      descriptionOfWork: "Replace the vanity and reset the toilet.",
      notes: "Client will choose the faucet.",
      terms: "",
      internalNote: "",
      lines: [{ description: "Vanity", quantity: 1, unitPriceCents: 45000, taxable: true }],
    });
    assert.ok(quote);
    const loaded = await getEstimate(adminA, quote.id);
    assert.equal(loaded?.descriptionOfWork, "Replace the vanity and reset the toilet.");
    assert.equal(loaded?.clientId, clientId);
    assert.equal(loaded?.propertyId, propertyId);
  });

  it("creates, edits, imports, and deletes a company template", async () => {
    const created = await saveQuoteTemplate(managerA, {
      name: "Water Heater Replacement",
      title: "Water heater replacement",
      descriptionOfWork: "Swap the tank and haul the old unit.",
      clientNotes: "Access to the closet is required.",
      items: [
        {
          name: "Water heater replacement",
          description: "50-gallon gas unit, installed.",
          quantity: 1,
          unitPriceCents: 100000,
          taxable: true,
        },
      ],
    });
    assert.equal(created.companyId, adminA.companyId);
    assert.equal(created.items[0]?.unitPriceCents, 100000);

    const edited = await saveQuoteTemplate(
      adminA,
      {
        name: "Water Heater Replacement",
        title: "Water heater replacement",
        descriptionOfWork: "Swap the tank, replace supply lines, and haul the old unit.",
        clientNotes: "Access to the closet is required.",
        items: [
          {
            name: "Water heater replacement",
            description: "50-gallon gas unit, installed.",
            quantity: 1,
            unitPriceCents: 100000,
            taxable: true,
          },
        ],
      },
      created.id,
    );
    assert.match(edited.descriptionOfWork, /supply lines/);

    const quote = await saveEstimate(adminA, {
      clientId,
      propertyId,
      title: "Keep this client",
      issueDate: todayKey(),
      expiryDate: addDateKey(todayKey(), 10),
      taxPercent: 0,
      discountType: "NONE",
      descriptionOfWork: "",
      notes: "",
      terms: "",
      internalNote: "",
      lines: [{ description: "Placeholder", quantity: 1, unitPriceCents: 0, taxable: true }],
    });
    assert.ok(quote);
    const imported = await applyQuoteTemplate(adminA, quote.id, created.id);
    assert.equal(imported.clientId, clientId);
    assert.equal(imported.propertyId, propertyId);
    assert.equal(imported.title, "Water heater replacement");
    assert.match(imported.descriptionOfWork ?? "", /supply lines/);
    assert.equal(imported.notes, "Access to the closet is required.");
    assert.equal(imported.lines.length, 1);
    assert.match(imported.lines[0]?.description ?? "", /Water heater replacement/);
    assert.match(imported.lines[0]?.description ?? "", /50-gallon gas unit/);
    assert.equal(imported.lines[0]?.description.includes("replacement50-gallon"), false);
    assert.equal(imported.totalCents, 100000);

    const fromQuote = await saveEstimateAsTemplate(adminA, quote.id, "Imported heater");
    assert.equal(fromQuote.name, "Imported heater");

    const listedB = await listQuoteTemplates(adminB);
    assert.equal(listedB.length, 0);
    assert.equal(await getQuoteTemplate(adminB, created.id), null);
    await assert.rejects(() => saveQuoteTemplate(adminB, {
      name: "Stolen",
      title: "Stolen",
      items: [{ name: "Nope", quantity: 1, unitPriceCents: 1, taxable: true }],
    }, created.id), AuthError);
    await assert.rejects(() => applyQuoteTemplate(adminB, quote.id, created.id), AuthError);
    await assert.rejects(() => listQuoteTemplates(techA), AuthError);
    await assert.rejects(() => saveQuoteTemplate(techA, {
      name: "Nope",
      title: "Nope",
      items: [{ name: "Nope", quantity: 1, unitPriceCents: 1, taxable: true }],
    }), AuthError);

    await deleteQuoteTemplate(adminA, created.id);
    assert.equal(await getQuoteTemplate(adminA, created.id), null);
  });

  it("counts overview buckets and a 30-day conversion rate", () => {
    const now = new Date("2026-12-22T18:00:00.000Z");
    const stats = quoteOverview(
      [
        { status: "DRAFT", expiryDate: null, issueDate: now, sentAt: null, approvedAt: null, updatedAt: now, totalCents: 1000 },
        { status: "SENT", expiryDate: null, issueDate: now, sentAt: now, approvedAt: null, updatedAt: now, totalCents: 2000 },
        { status: "CHANGES_REQUESTED", expiryDate: null, issueDate: now, sentAt: now, approvedAt: null, updatedAt: now, totalCents: 3000 },
        { status: "CONVERTED", expiryDate: null, issueDate: now, sentAt: now, approvedAt: now, updatedAt: now, totalCents: 4000 },
      ],
      now,
    );
    assert.equal(stats.overview.draft, 1);
    assert.equal(stats.overview.awaiting, 1);
    assert.equal(stats.overview.changes, 1);
    assert.equal(stats.overview.approved, 1);
    assert.equal(stats.sentCount, 3);
    assert.equal(stats.convertedCount, 1);
    assert.equal(stats.convertedCents, 4000);
    assert.equal(Math.round(stats.conversionRate * 100), 33);
  });
});
