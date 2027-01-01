import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { clientMatchesQuery, propertySummary, toClientPickerOption } from "../src/lib/client-picker";
import { addProperty, saveClient } from "../src/server/clients";
import { saveEstimate } from "../src/server/estimates";
import { getInvoice, saveInvoice } from "../src/server/invoices";
import { createJob } from "../src/server/jobs";
import { saveRequest } from "../src/server/requests";
import { addDateKey, todayKey } from "../src/lib/dates";
import { readFileSync } from "node:fs";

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
  await prisma.invoiceLine.deleteMany({ where: { invoice: { companyId: { in: companyIds } } } });
  await prisma.invoice.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.request.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.estimateLine.deleteMany({ where: { estimate: { companyId: { in: companyIds } } } });
  await prisma.estimate.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.property.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

async function adminCookie() {
  const { SESSION_COOKIE, signSession } = await import("../src/lib/jwt");
  return `${SESSION_COOKIE}=${await signSession(admin.userId, "ADMIN")}`;
}

async function requireApp() {
  const health = await fetch("http://127.0.0.1:43123/api/health").catch(() => null);
  if (!health?.ok) assert.fail("The app must be running on port 43123 to verify the client picker.");
}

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

    await requireApp();
    const cookie = await adminCookie();
    const quotes = await fetch("http://127.0.0.1:43123/estimates", { headers: { cookie } });
    const quotesHtml = await quotes.text();
    assert.match(quotesHtml, /New Quote/);
    const created = await fetch("http://127.0.0.1:43123/estimates/new", { headers: { cookie } });
    const html = await created.text();
    assert.match(html, /Select a client/);
    const picker = readFileSync("src/components/client-picker.tsx", "utf8");
    assert.match(picker, /\+ Create new client/);
    assert.match(picker, /• Active/);
    assert.match(picker, /stopPropagation/);
  });

  it("creates a client and property, then uses them on a new job, invoice, and request", async () => {
    const client = await saveClient(admin, {
      name: "Job Invoice Request",
      companyName: "Picker Co",
      email: `jir@${tag}.test`,
      phone: "512-555-0188",
    });
    assert.ok(client);
    const property = await addProperty(admin, client.id, {
      line1: "88 Rainey St",
      city: "Austin",
      state: "TX",
      postalCode: "78701",
    });
    assert.ok(property);

    const job = await createJob(admin, {
      clientId: client.id,
      propertyId: property.id,
      title: "Kitchen punch list",
    });
    assert.equal(job.clientId, client.id);
    assert.equal(job.propertyId, property.id);

    const invoice = await saveInvoice(admin, {
      clientId: client.id,
      propertyId: property.id,
      title: "Standalone invoice",
      issueDate: todayKey(),
      dueDate: addDateKey(todayKey(), 14),
      taxPercent: 0,
      discountType: "NONE",
      notes: "",
      terms: "",
      internalNote: "",
      lines: [
        {
          description: "Cabinet install",
          details: "Hang uppers and lowers.\nAdjust doors after.",
          quantity: 1,
          unitPriceCents: 180000,
          taxable: true,
        },
      ],
    });
    assert.ok(invoice);
    const loadedInvoice = await getInvoice(admin, invoice.id);
    assert.equal(loadedInvoice?.clientId, client.id);
    assert.equal(loadedInvoice?.propertyId, property.id);
    assert.equal(loadedInvoice?.lines[0]?.description, "Cabinet install");
    assert.equal(loadedInvoice?.lines[0]?.details, "Hang uppers and lowers.\nAdjust doors after.");

    const request = await saveRequest(admin, {
      clientId: client.id,
      propertyId: property.id,
      title: "Need a site visit",
      description: "Measure the kitchen.",
    });
    assert.equal(request?.clientId, client.id);
    assert.equal(request?.propertyId, property.id);

    await requireApp();
    const cookie = await adminCookie();
    const jobs = await fetch("http://127.0.0.1:43123/jobs", { headers: { cookie } });
    assert.match(await jobs.text(), /New job/);
    const newJob = await fetch("http://127.0.0.1:43123/jobs/new", { headers: { cookie } });
    assert.equal(newJob.status, 200);
    assert.match(await newJob.text(), /Select a client/);

    const invoices = await fetch("http://127.0.0.1:43123/invoices", { headers: { cookie } });
    assert.match(await invoices.text(), /New invoice/);
    const newInvoice = await fetch("http://127.0.0.1:43123/invoices/new", { headers: { cookie } });
    const invoiceHtml = await newInvoice.text();
    assert.match(invoiceHtml, /Select a client/);
    assert.match(invoiceHtml, /Name/);
    assert.match(invoiceHtml, /Quantity/);
    assert.match(invoiceHtml, /Unit price/);
    assert.match(invoiceHtml, /Description/);

    const newRequest = await fetch("http://127.0.0.1:43123/requests/new", { headers: { cookie } });
    assert.match(await newRequest.text(), /Select a client/);

    const picker = readFileSync("src/components/client-picker.tsx", "utf8");
    const documentForm = readFileSync("src/components/document-form.tsx", "utf8");
    const editors = readFileSync("src/components/editors.tsx", "utf8");
    const schedule = readFileSync("src/components/schedule-board.tsx", "utf8");
    const lineItems = readFileSync("src/components/line-item-editor.tsx", "utf8");
    assert.match(picker, /\+ Create new client/);
    assert.match(picker, /stopPropagation/);
    assert.match(documentForm, /ClientPicker/);
    assert.match(documentForm, /PropertyPicker/);
    assert.doesNotMatch(documentForm, /htmlFor="client"/);
    assert.match(editors, /export function JobForm/);
    assert.match(editors, /export function RequestForm/);
    assert.match(editors, /ClientPicker/);
    assert.match(schedule, /ClientPicker/);
    assert.match(schedule, /PropertyPicker/);
    assert.match(lineItems, /aria-label="Name"/);
    assert.match(lineItems, /aria-label="Quantity"/);
    assert.match(lineItems, /aria-label="Unit price"/);
    assert.match(lineItems, /aria-label="Description"/);
    assert.match(lineItems, /resize-y/);
  });
});
