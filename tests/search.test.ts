import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import { amountMatches, recordMatches } from "../src/lib/search-match";
import type { Viewer } from "../src/lib/guards";
import { todayKey, addDateKey } from "../src/lib/dates";
import { saveClient } from "../src/server/clients";
import { saveEstimate } from "../src/server/estimates";
import { createInvoiceFromEstimate } from "../src/server/invoices";
import { createJobFromEstimate } from "../src/server/jobs";
import { saveRequest } from "../src/server/requests";
import { decideEstimateByToken } from "../src/server/estimates";
import { searchWorkspace } from "../src/server/search";

const tag = `search-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string | null, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

function titles(groups: { items: { title: string; subtitle: string }[] }[]) {
  return groups.flatMap((group) => group.items.map((item) => `${item.title} ${item.subtitle}`)).join("\n");
}

let adminA: Viewer;
let adminB: Viewer;
let techA: Viewer;
let master: Viewer;
let estimateNumber = "";
let invoiceNumber = "";
let jobNumber = "";
let requestNumber = "";

before(async () => {
  const passwordHash = await hash("search-test", 4);
  const companyA = await prisma.company.create({
    data: { name: `Search Alpha ${tag}`, slug: `search-alpha-${tag}`, email: `alpha@${tag}.test`, plan: "GROWTH", subscriptionStatus: "ACTIVE" },
  });
  const companyB = await prisma.company.create({
    data: { name: `Search Beta ${tag}`, slug: `search-beta-${tag}`, email: `beta@${tag}.test`, plan: "STARTER", subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(companyA.id, companyB.id);
  await prisma.user.createMany({
    data: [
      { id: `${tag}-admin-a`, companyId: companyA.id, name: "Ada Admin", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
      { id: `${tag}-tech-a`, companyId: companyA.id, name: "Theo Tech", email: `theo@${tag}.test`, passwordHash, role: "TECHNICIAN" },
      { id: `${tag}-admin-b`, companyId: companyB.id, name: "Bea Admin", email: `bea@${tag}.test`, passwordHash, role: "ADMIN" },
      { id: `${tag}-master`, name: "Master", email: `master@${tag}.test`, passwordHash, role: "MASTER" },
    ],
  });
  adminA = viewer(`${tag}-admin-a`, "ADMIN", companyA.id, "Ada");
  adminB = viewer(`${tag}-admin-b`, "ADMIN", companyB.id, "Bea");
  techA = viewer(`${tag}-tech-a`, "TECHNICIAN", companyA.id, "Theo");
  master = viewer(`${tag}-master`, "MASTER", null, "Master");

  const client = await saveClient(adminA, {
    name: "Rosa Delgado",
    email: "rosa.search@email.test",
    phone: "(512) 555-0199",
    notes: "",
  });
  assert.ok(client);
  const property = await prisma.property.create({
    data: {
      companyId: companyA.id,
      clientId: client.id,
      line1: "418 Barton Springs",
      city: "Austin",
      state: "TX",
      postalCode: "78704",
    },
  });
  const request = await saveRequest(adminA, {
    clientId: client.id,
    propertyId: property.id,
    title: "Front porch repair",
    description: "Soft boards by the steps",
  });
  assert.ok(request);
  requestNumber = request.number;

  const estimate = await saveEstimate(adminA, {
    clientId: client.id,
    propertyId: property.id,
    title: "Front porch repair",
    issueDate: todayKey(),
    expiryDate: addDateKey(todayKey(), 14),
    taxPercent: 0,
    discountType: "NONE",
    notes: "",
    terms: "",
    internalNote: "",
    lines: [{ description: "Porch", quantity: 1, unitPriceCents: 321500, taxable: false }],
  });
  assert.ok(estimate);
  estimateNumber = estimate.number;
  await prisma.estimate.update({ where: { id: estimate.id }, data: { status: "SENT" } });
  await decideEstimateByToken(estimate.publicToken, "APPROVED", "Rosa Delgado", "Yes");
  const job = await createJobFromEstimate(adminA, estimate.id);
  jobNumber = job.number;
  await prisma.job.update({ where: { id: job.id }, data: { assignedTechnicianId: techA.userId, propertyId: property.id } });
  const invoice = await createInvoiceFromEstimate(adminA, estimate.id);
  assert.ok(invoice);
  invoiceNumber = invoice.number;

  const other = await saveClient(adminB, {
    name: "Hidden Harbor Client",
    email: "hidden@email.test",
    phone: "5125550000",
    notes: "",
  });
  assert.ok(other);
  await prisma.property.create({
    data: {
      companyId: companyB.id,
      clientId: other.id,
      line1: "418 Barton Springs",
      city: "Austin",
      state: "TX",
      postalCode: "78704",
    },
  });
  const otherEstimate = await saveEstimate(adminB, {
    clientId: other.id,
    propertyId: null,
    title: "Secret beta quote",
    issueDate: todayKey(),
    expiryDate: addDateKey(todayKey(), 7),
    taxPercent: 0,
    discountType: "NONE",
    notes: "",
    terms: "",
    internalNote: "",
    lines: [{ description: "Hidden", quantity: 1, unitPriceCents: 321500, taxable: false }],
  });
  assert.ok(otherEstimate);

  await prisma.job.create({
    data: {
      companyId: companyA.id,
      clientId: client.id,
      number: `JOB-OTHER-${tag}`,
      title: "Unassigned punch list",
      createdById: adminA.userId,
    },
  });
});

after(async () => {
  await prisma.payment.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.invoiceLine.deleteMany({ where: { invoice: { companyId: { in: companyIds } } } });
  await prisma.invoice.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.estimateLine.deleteMany({ where: { estimate: { companyId: { in: companyIds } } } });
  await prisma.estimate.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.request.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.property.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { OR: [{ companyId: { in: companyIds } }, { email: `master@${tag}.test` }] } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("search matching", () => {
  it("matches dollar amounts typed with or without symbols", () => {
    assert.equal(amountMatches(321500, "3215"), true);
    assert.equal(amountMatches(321500, "$3,215"), true);
    assert.equal(amountMatches(120000, "1200"), true);
    assert.equal(amountMatches(321503, "3215"), true);
    assert.equal(amountMatches(9900, "3215"), false);
    assert.equal(recordMatches("EST-100 Front porch", "porch"), true);
  });
});

describe("workspace search", () => {
  it("finds clients, addresses, requests, estimates, jobs, and invoices", async () => {
    const byClient = await searchWorkspace(adminA, "Rosa");
    assert.match(titles(byClient.groups), /Rosa Delgado/);
    const byDomain = await searchWorkspace(adminA, "est");
    assert.equal(byDomain.groups.some((group) => group.key === "clients" && group.items.some((item) => item.title === "Rosa Delgado")), false);

    const byAddress = await searchWorkspace(adminA, "Barton");
    assert.match(titles(byAddress.groups), /Rosa Delgado/);
    assert.match(titles(byAddress.groups), /418 Barton Springs/);

    const byRequest = await searchWorkspace(adminA, "Front porch");
    assert.equal(byRequest.groups.some((group) => group.key === "requests"), true);
    assert.equal(byRequest.groups.some((group) => group.items.some((item) => /Request #/.test(item.title))), false);

    const byEstimate = await searchWorkspace(adminA, estimateNumber);
    assert.equal(byEstimate.groups.some((group) => group.key === "estimates"), true);

    const byAmount = await searchWorkspace(adminA, "$3,215");
    assert.equal(byAmount.groups.some((group) => group.key === "estimates" && group.items.some((item) => item.title.includes(estimateNumber))), true);
    assert.equal(byAmount.groups.some((group) => group.key === "invoices" && group.items.some((item) => item.title.includes(invoiceNumber))), true);
    assert.equal(byAmount.groups.some((group) => group.key === "jobs" && group.items.some((item) => item.title.includes(jobNumber))), true);

    const byJob = await searchWorkspace(adminA, jobNumber);
    assert.equal(byJob.groups.some((group) => group.key === "jobs"), true);

    const byInvoice = await searchWorkspace(adminA, invoiceNumber);
    assert.equal(byInvoice.groups.some((group) => group.key === "invoices"), true);
  });

  it("keeps search inside the company and scopes technicians", async () => {
    const leaked = await searchWorkspace(adminA, "Hidden Harbor");
    assert.equal(titles(leaked.groups).includes("Hidden Harbor"), false);
    assert.equal(titles(leaked.groups).includes("Secret beta"), false);

    const otherCompany = await searchWorkspace(adminB, "Rosa");
    assert.equal(titles(otherCompany.groups).includes("Rosa Delgado"), false);
    const otherAddress = await searchWorkspace(adminB, "Barton");
    assert.equal(titles(otherAddress.groups).includes("Hidden Harbor Client"), true);
    assert.equal(titles(otherAddress.groups).includes("Rosa Delgado"), false);

    const tech = await searchWorkspace(techA, "Rosa");
    assert.equal(tech.groups.some((group) => group.key === "estimates"), false);
    assert.equal(tech.groups.some((group) => group.key === "invoices"), false);
    assert.equal(tech.groups.some((group) => group.key === "requests"), false);
    assert.match(titles(tech.groups), /Rosa Delgado/);

    const techJob = await searchWorkspace(techA, jobNumber);
    assert.equal(techJob.groups.some((group) => group.key === "jobs" && group.items.some((item) => item.title.includes(jobNumber))), true);

    const techHidden = await searchWorkspace(techA, "Unassigned punch");
    assert.equal(titles(techHidden.groups).includes("Unassigned punch"), false);

    const techInvoice = await searchWorkspace(techA, invoiceNumber);
    assert.equal(techInvoice.groups.some((group) => group.key === "invoices"), false);
  });

  it("lets the master search companies without opening tenant records", async () => {
    const companies = await searchWorkspace(master, "Search Alpha");
    assert.equal(companies.groups.some((group) => group.key === "companies"), true);
    assert.equal(companies.groups.some((group) => group.key === "clients"), false);
    const tenant = await searchWorkspace(master, "Rosa");
    assert.equal(titles(tenant.groups).includes("Rosa Delgado"), false);
  });

  it("finds Settings pages for Forms and Team at their new locations", async () => {
    const forms = await searchWorkspace(adminA, "Forms");
    assert.equal(forms.groups.some((group) => group.items.some((item) => item.href === "/settings/forms")), true);
    const team = await searchWorkspace(adminA, "Team");
    assert.equal(team.groups.some((group) => group.items.some((item) => item.href === "/settings/team")), true);
    const spanish = await searchWorkspace(adminA, "Formularios");
    assert.equal(spanish.groups.some((group) => group.items.some((item) => item.href === "/settings/forms")), true);
    const techForms = await searchWorkspace(techA, "Forms");
    assert.equal(techForms.groups.some((group) => group.items.some((item) => item.href === "/settings/forms")), false);
  });
});
