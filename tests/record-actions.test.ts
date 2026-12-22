import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { addDateKey, todayKey } from "../src/lib/dates";
import { saveClient } from "../src/server/clients";
import { saveEstimate } from "../src/server/estimates";
import { createInvoiceFromJob, getInvoice, voidInvoice } from "../src/server/invoices";
import { getJob, updateJob } from "../src/server/jobs";
import { getPortalInvoice, getPortalQuote } from "../src/server/portal";
import {
  createJobFromRequest,
  duplicateEstimate,
  duplicateInvoice,
  duplicateJob,
} from "../src/server/record-actions";
import { saveRequest } from "../src/server/requests";

const tag = `more-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

let admin: Viewer;
let clientId = "";
let portalToken = "";

before(async () => {
  const passwordHash = await hash("more-test", 4);
  const company = await prisma.company.create({
    data: { name: `More ${tag}`, slug: `more-${tag}`, email: `office@${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(company.id);
  await prisma.user.create({
    data: { id: `${tag}-admin`, companyId: company.id, name: "Ada Admin", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
  });
  admin = viewer(`${tag}-admin`, "ADMIN", company.id, "Ada");
  const client = await saveClient(admin, { name: "Casey Client", email: `casey@${tag}.test`, phone: "", notes: "" });
  assert.ok(client);
  clientId = client.id;
  portalToken = client.portalToken;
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
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("record more actions", () => {
  it("converts a request to a job and keeps the request", async () => {
    const request = await saveRequest(admin, { clientId, title: "Loose handrail", description: "Front steps" });
    assert.ok(request);
    const job = await createJobFromRequest(admin, request.id);
    const kept = await prisma.request.findUnique({ where: { id: request.id } });
    assert.equal(kept?.status, "CONVERTED");
    assert.equal(kept?.title, "Loose handrail");
    assert.equal(job.requestId, request.id);
    assert.equal(job.clientId, clientId);
    assert.equal(job.description, "Front steps");
  });

  it("creates similar quotes, jobs, and invoices", async () => {
    const quote = await saveEstimate(admin, {
      clientId,
      propertyId: null,
      title: "Deck boards",
      issueDate: todayKey(),
      expiryDate: addDateKey(todayKey(), 10),
      taxPercent: 0,
      discountType: "NONE",
      notes: "Replace boards",
      terms: "Net 15",
      internalNote: "",
      lines: [{ description: "Boards", quantity: 4, unitPriceCents: 1200, taxable: false }],
    });
    assert.ok(quote);
    const copy = await duplicateEstimate(admin, quote.id);
    assert.notEqual(copy.id, quote.id);
    assert.equal(copy.status, "DRAFT");
    assert.equal(copy.clientId, clientId);
    const copiedLines = await prisma.estimateLine.findMany({ where: { estimateId: copy.id } });
    assert.equal(copiedLines[0]?.description, "Boards");
    assert.equal(copiedLines[0]?.unitPriceCents, 1200);

    const job = await createJobFromRequest(admin, (await saveRequest(admin, { clientId, title: "Deck boards", description: "Replace boards" }))!.id);
    const similarJob = await duplicateJob(admin, job.id);
    assert.notEqual(similarJob.id, job.id);
    assert.equal(similarJob.clientId, clientId);
    assert.equal(similarJob.title, "Deck boards");
    assert.match(similarJob.description, /Replace boards/);

    const invoice = await createInvoiceFromJob(admin, job.id);
    assert.ok(invoice);
    const similarInvoice = await duplicateInvoice(admin, invoice.id);
    assert.ok(similarInvoice);
    assert.notEqual(similarInvoice.id, invoice.id);
    assert.equal(similarInvoice.status, "DRAFT");
    assert.equal(similarInvoice.clientId, clientId);
    const invoiceLines = await prisma.invoiceLine.findMany({ where: { invoiceId: similarInvoice.id } });
    assert.equal(invoiceLines.length > 0, true);
  });

  it("closes a job and voids an invoice", async () => {
    const request = await saveRequest(admin, { clientId, title: "Close me", description: "Done soon" });
    assert.ok(request);
    const job = await createJobFromRequest(admin, request.id);
    await updateJob(admin, job.id, { status: "COMPLETED" });
    const closed = await getJob(admin, job.id);
    assert.equal(closed?.status, "COMPLETED");

    const invoice = await createInvoiceFromJob(admin, job.id);
    assert.ok(invoice);
    await voidInvoice(admin, invoice.id);
    const voided = await getInvoice(admin, invoice.id);
    assert.equal(voided?.status, "VOID");
  });

  it("records a client portal view on a quote and an invoice", async () => {
    const quote = await saveEstimate(admin, {
      clientId,
      propertyId: null,
      title: "Portal view",
      issueDate: todayKey(),
      expiryDate: addDateKey(todayKey(), 10),
      taxPercent: 0,
      discountType: "NONE",
      notes: "",
      terms: "",
      internalNote: "",
      lines: [{ description: "Visit", quantity: 1, unitPriceCents: 5000, taxable: false }],
    });
    assert.ok(quote);
    await prisma.estimate.update({ where: { id: quote.id }, data: { status: "SENT", sentAt: new Date() } });
    await getPortalQuote(portalToken, quote.id);
    const viewedQuote = await prisma.estimate.findUnique({ where: { id: quote.id } });
    assert.ok(viewedQuote?.portalViewedAt);

    const request = await saveRequest(admin, { clientId, title: "Portal invoice", description: "" });
    assert.ok(request);
    const job = await createJobFromRequest(admin, request.id);
    const invoice = await createInvoiceFromJob(admin, job.id);
    assert.ok(invoice);
    await prisma.invoice.update({ where: { id: invoice.id }, data: { status: "SENT", sentAt: new Date() } });
    const opened = await getPortalInvoice(portalToken, invoice.id);
    assert.ok(opened?.portalViewedAt);
    const viewedInvoice = await prisma.invoice.findUnique({ where: { id: invoice.id } });
    assert.ok(viewedInvoice?.portalViewedAt);
  });
});
