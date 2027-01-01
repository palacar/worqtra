import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import { AuthError, type Viewer } from "../src/lib/guards";
import { addDateKey, todayKey } from "../src/lib/dates";
import { saveClient } from "../src/server/clients";
import { ensureEstimateForRequest, saveEstimate } from "../src/server/estimates";
import { createInvoiceFromJob, getInvoice } from "../src/server/invoices";
import { createJobFromEstimate, getJob, updateJob } from "../src/server/jobs";
import { portalRecordMatches } from "../src/lib/portal-search";
import {
  declinePortalQuote,
  getPortalDashboard,
  getPortalQuote,
  postPortalQuoteMessage,
  replyToQuote,
  signPortalQuote,
  submitPortalRequest,
} from "../src/server/portal";
import { saveRequest } from "../src/server/requests";

const tag = `portal-${Date.now()}`;
const companyIds: string[] = [];
const signature =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function viewer(userId: string, role: Viewer["role"], companyId: string, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

let admin: Viewer;
let tech: Viewer;
let clientAId = "";
let clientBId = "";
let tokenA = "";
let tokenB = "";

before(async () => {
  const passwordHash = await hash("portal-test", 4);
  const company = await prisma.company.create({
    data: { name: `Portal ${tag}`, slug: `portal-${tag}`, email: `office@${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(company.id);
  await prisma.user.createMany({
    data: [
      { id: `${tag}-admin`, companyId: company.id, name: "Ada Admin", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
      { id: `${tag}-tech`, companyId: company.id, name: "Theo Tech", email: `theo@${tag}.test`, passwordHash, role: "TECHNICIAN" },
    ],
  });
  admin = viewer(`${tag}-admin`, "ADMIN", company.id, "Ada");
  tech = viewer(`${tag}-tech`, "TECHNICIAN", company.id, "Theo");
  const clientA = await saveClient(admin, { name: "Avery Client", email: `avery@${tag}.test`, phone: "", notes: "" });
  const clientB = await saveClient(admin, { name: "Blair Client", email: `blair@${tag}.test`, phone: "", notes: "" });
  assert.ok(clientA?.portalToken);
  assert.ok(clientB?.portalToken);
  clientAId = clientA.id;
  clientBId = clientB.id;
  tokenA = clientA.portalToken;
  tokenB = clientB.portalToken;
});

after(async () => {
  await prisma.quoteMessage.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.payment.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.invoiceLine.deleteMany({ where: { invoice: { companyId: { in: companyIds } } } });
  await prisma.invoice.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.estimateLine.deleteMany({ where: { estimate: { companyId: { in: companyIds } } } });
  await prisma.estimate.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.request.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.property.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

async function draftQuote(clientId: string, title: string) {
  const estimate = await saveEstimate(admin, {
    clientId,
    propertyId: null,
    title,
    issueDate: todayKey(),
    expiryDate: addDateKey(todayKey(), 14),
    taxPercent: 0,
    discountType: "NONE",
    notes: `${title} scope`,
    terms: "Valid for two weeks",
    internalNote: "",
    lines: [{ description: title, quantity: 1, unitPriceCents: 25000, taxable: false }],
  });
  assert.ok(estimate);
  return estimate;
}

describe("request to quote conversion", () => {
  it("keeps the request, marks it converted, and links the quote", async () => {
    const request = await saveRequest(admin, {
      clientId: clientAId,
      title: "Leaking sill",
      description: "Water at the kitchen sill",
    });
    assert.ok(request);
    const quote = await ensureEstimateForRequest(admin, request.id);
    const kept = await prisma.request.findUnique({ where: { id: request.id } });
    assert.equal(kept?.status, "CONVERTED");
    assert.equal(kept?.title, "Leaking sill");
    assert.equal(quote.requestId, request.id);
    assert.equal(quote.clientId, clientAId);
    assert.equal(quote.title, "");
    assert.equal(quote.notes, "");
    assert.equal(quote.descriptionOfWork ?? "", "");
    const lines = await prisma.estimateLine.findMany({ where: { estimateId: quote.id } });
    assert.equal(lines.length, 1);
    assert.equal(lines[0]?.description, "");
    assert.equal(lines[0]?.details ?? "", "");
    await assert.rejects(() => ensureEstimateForRequest(tech, request.id), AuthError);
  });
});

describe("client portal isolation", () => {
  it("shows only that client's quotes, jobs, and invoices", async () => {
    const quoteA = await draftQuote(clientAId, "Porch rail");
    const quoteB = await draftQuote(clientBId, "Other house");
    await prisma.estimate.update({ where: { id: quoteA.id }, data: { status: "SENT", sentAt: new Date() } });
    await prisma.estimate.update({ where: { id: quoteB.id }, data: { status: "SENT", sentAt: new Date() } });
    const jobB = await createJobFromEstimate(admin, quoteB.id);
    const invoiceB = await createInvoiceFromJob(admin, jobB.id);
    assert.ok(invoiceB);
    await prisma.invoice.update({ where: { id: invoiceB.id }, data: { status: "SENT" } });

    const dash = await getPortalDashboard(tokenA);
    assert.ok(dash);
    assert.equal(dash.client.id, clientAId);
    assert.ok(dash.estimates.some((estimate) => estimate.id === quoteA.id));
    assert.equal(dash.estimates.some((estimate) => estimate.id === quoteB.id), false);
    assert.equal(dash.jobs.some((job) => job.id === jobB.id), false);
    assert.equal(dash.invoices.some((invoice) => invoice.id === invoiceB.id), false);
    assert.equal(await getPortalQuote(tokenA, quoteB.id), null);
    await assert.rejects(() => postPortalQuoteMessage(tokenA, quoteB.id, "Can you change this?", false), /not on this client portal/);
    const other = await getPortalDashboard(tokenB);
    assert.ok(other?.estimates.some((estimate) => estimate.id === quoteB.id));
  });

  it("lets a client submit a request and keeps it inside that client", async () => {
    const property = await prisma.property.create({
      data: {
        companyId: admin.companyId!,
        clientId: clientAId,
        label: "Home",
        line1: "14 Oak St",
        city: "Austin",
        state: "TX",
        postalCode: "78703",
      },
    });
    const otherProperty = await prisma.property.create({
      data: {
        companyId: admin.companyId!,
        clientId: clientBId,
        label: "Other",
        line1: "90 Pine St",
        city: "Austin",
        state: "TX",
        postalCode: "78704",
      },
    });
    const created = await submitPortalRequest(tokenA, {
      title: "Gate latch sticks",
      description: "Side gate will not close",
      propertyId: property.id,
    });
    assert.equal(created.clientId, clientAId);
    assert.equal(created.companyId, admin.companyId);
    assert.equal(created.status, "NEW");
    assert.match(created.description, /client portal/);
    assert.equal(created.preferredTimeWindow, "ANYTIME");
    const detailed = await submitPortalRequest(tokenA, {
      description: "Water heater is leaking onto the garage floor",
      propertyId: property.id,
      preferredDate: "2027-01-12",
      alternateDate: "2027-01-13",
      preferredTimeWindow: "MORNING",
      contactName: "Avery Client",
      contactPhone: "5125550100",
      contactEmail: "avery@example.com",
    });
    assert.equal(detailed.title, "Water heater is leaking onto the garage floor");
    assert.equal(detailed.preferredTimeWindow, "MORNING");
    assert.equal(detailed.contactName, "Avery Client");
    assert.ok(detailed.preferredDate);
    assert.ok(detailed.alternateDate);
    const notice = await prisma.notification.findFirst({ where: { event: "requestReceived", href: `/requests/${detailed.id}` } });
    assert.ok(notice);
    const dash = await getPortalDashboard(tokenA);
    assert.ok(dash?.requests.some((request) => request.id === created.id));
    const otherDash = await getPortalDashboard(tokenB);
    assert.equal(otherDash?.requests.some((request) => request.id === created.id), false);
    await assert.rejects(
      () => submitPortalRequest(tokenA, { title: "Wrong house", description: "No", propertyId: otherProperty.id }),
      /one of your properties/,
    );
  });
});

describe("client portal search", () => {
  it("matches address, number, title, and work order", () => {
    const fields = ["EST-2214", "Primary bath remodel", "90 Barton Springs Rd, Austin, TX 78704", "JOB-4102"];
    assert.equal(portalRecordMatches(fields, "barton"), true);
    assert.equal(portalRecordMatches(fields, "EST-2214"), true);
    assert.equal(portalRecordMatches(fields, "bath"), true);
    assert.equal(portalRecordMatches(fields, "JOB-4102"), true);
    assert.equal(portalRecordMatches(fields, "garage"), false);
  });
});

describe("client quote decisions and messages", () => {
  it("stores a signature, decline, and a two-way message thread", async () => {
    const signed = await draftQuote(clientAId, "Signed bath");
    await prisma.estimate.update({ where: { id: signed.id }, data: { status: "SENT", sentAt: new Date() } });
    await signPortalQuote(tokenA, signed.id, { name: "Avery Client", signatureData: signature });
    const approved = await prisma.estimate.findUnique({ where: { id: signed.id } });
    assert.equal(approved?.status, "APPROVED");
    assert.equal(approved?.signedByName, "Avery Client");
    assert.ok(approved?.signedAt);
    assert.equal(approved?.signatureData, signature);

    const declined = await draftQuote(clientAId, "Declined bath");
    await prisma.estimate.update({ where: { id: declined.id }, data: { status: "SENT", sentAt: new Date() } });
    await declinePortalQuote(tokenA, declined.id, "Too much tile");
    const closed = await prisma.estimate.findUnique({ where: { id: declined.id } });
    assert.equal(closed?.status, "DECLINED");
    assert.equal(closed?.decisionNote, "Too much tile");

    const talked = await draftQuote(clientAId, "Talked bath");
    await prisma.estimate.update({ where: { id: talked.id }, data: { status: "SENT", sentAt: new Date() } });
    await postPortalQuoteMessage(tokenA, talked.id, "Please use a darker grout.", true);
    const changed = await prisma.estimate.findUnique({ where: { id: talked.id } });
    assert.equal(changed?.status, "CHANGES_REQUESTED");
    await replyToQuote(admin, talked.id, "We can switch the grout.");
    const thread = await prisma.quoteMessage.findMany({ where: { estimateId: talked.id }, orderBy: { createdAt: "asc" } });
    assert.equal(thread.length, 2);
    assert.equal(thread[0]?.authorRole, "CLIENT");
    assert.equal(thread[1]?.authorRole, "OFFICE");
    assert.equal(thread[1]?.body, "We can switch the grout.");
    const changeNotice = await prisma.notification.findFirst({ where: { event: "quoteChanges", href: `/estimates/${talked.id}` } });
    assert.match(changeNotice?.body ?? "", /darker grout/);

    await prisma.company.update({ where: { id: admin.companyId! }, data: { clientsCanRequestChanges: false, requireClientSignatures: false } });
    const blocked = await draftQuote(clientAId, "No changes");
    await prisma.estimate.update({ where: { id: blocked.id }, data: { status: "SENT", sentAt: new Date() } });
    await assert.rejects(() => postPortalQuoteMessage(tokenA, blocked.id, "Please lower the price.", true), /not taking change requests/);
    await signPortalQuote(tokenA, blocked.id, { name: "Avery Client", signatureData: "" });
    const approvedWithoutInk = await prisma.estimate.findUnique({ where: { id: blocked.id } });
    assert.equal(approvedWithoutInk?.status, "APPROVED");
    assert.equal(approvedWithoutInk?.signatureData, null);
    await prisma.company.update({ where: { id: admin.companyId! }, data: { clientsCanRequestChanges: true, requireClientSignatures: true } });
  });
});

describe("quote to job and invoice", () => {
  it("converts an unsigned quote and a signed quote into jobs", async () => {
    const unsigned = await draftQuote(clientAId, "Unsigned job");
    const unsignedJob = await createJobFromEstimate(admin, unsigned.id);
    assert.equal(unsignedJob.estimateId, unsigned.id);
    assert.equal(unsignedJob.clientId, clientAId);
    assert.match(unsignedJob.description, /Unsigned job scope/);

    const signed = await draftQuote(clientAId, "Signed job");
    await prisma.estimate.update({ where: { id: signed.id }, data: { status: "SENT", sentAt: new Date() } });
    await signPortalQuote(tokenA, signed.id, { name: "Avery Client", signatureData: signature });
    const signedJob = await createJobFromEstimate(admin, signed.id);
    assert.equal(signedJob.estimateId, signed.id);
    const converted = await prisma.estimate.findUnique({ where: { id: signed.id } });
    assert.equal(converted?.status, "CONVERTED");
    assert.equal(converted?.signatureData, signature);
  });

  it("marks a job completed and creates an invoice with the quote lines", async () => {
    const quote = await draftQuote(clientAId, "Invoice job");
    const job = await createJobFromEstimate(admin, quote.id);
    await updateJob(admin, job.id, { status: "COMPLETED" });
    const done = await getJob(admin, job.id);
    assert.equal(done?.status, "COMPLETED");
    const invoice = await createInvoiceFromJob(admin, job.id);
    assert.ok(invoice);
    const saved = await getInvoice(admin, invoice.id);
    assert.equal(saved?.jobId, job.id);
    assert.equal(saved?.clientId, clientAId);
    assert.equal(saved?.lines[0]?.description, "Invoice job");
    assert.equal(saved?.lines[0]?.unitPriceCents, 25000);
  });
});
