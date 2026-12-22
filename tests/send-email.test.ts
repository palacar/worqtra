import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { addDateKey, todayKey } from "../src/lib/dates";
import { saveClient } from "../src/server/clients";
import { saveEstimate } from "../src/server/estimates";
import { createInvoiceFromEstimate } from "../src/server/invoices";
import { sendInvoiceEmail, sendQuoteEmail } from "../src/server/send-document";

const tag = `send-${Date.now()}`;
const companyIds: string[] = [];
let admin: Viewer;
let quoteId = "";
let invoiceId = "";

before(async () => {
  const passwordHash = await hash("send-test", 4);
  const company = await prisma.company.create({
    data: { name: `Send ${tag}`, slug: `send-${tag}`, email: `office@${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(company.id);
  await prisma.user.create({
    data: { id: `${tag}-admin`, companyId: company.id, name: "Ada Admin", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
  });
  admin = { userId: `${tag}-admin`, role: "ADMIN", companyId: company.id, name: "Ada", email: `ada@${tag}.test` };
  const client = await saveClient(admin, { name: "Riley Client", email: `riley@${tag}.test`, phone: "", notes: "" });
  assert.ok(client);
  const quote = await saveEstimate(admin, {
    clientId: client.id,
    propertyId: null,
    title: "Fence repair",
    issueDate: todayKey(),
    expiryDate: addDateKey(todayKey(), 14),
    taxPercent: 0,
    discountType: "NONE",
    notes: "",
    terms: "",
    internalNote: "",
    lines: [{ description: "Posts", quantity: 1, unitPriceCents: 18000, taxable: false }],
  });
  assert.ok(quote);
  quoteId = quote.id;
});

after(async () => {
  await prisma.message.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.invoiceLine.deleteMany({ where: { invoice: { companyId: { in: companyIds } } } });
  await prisma.invoice.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.estimateLine.deleteMany({ where: { estimate: { companyId: { in: companyIds } } } });
  await prisma.estimate.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("quote and invoice email", () => {
  it("marks a quote sent in demo mode and returns the client portal link", async () => {
    const result = await sendQuoteEmail(admin, quoteId, {
      to: `riley@${tag}.test, office-copy@${tag}.test`,
      subject: "Quote from Send Co",
      message: "Please review this quote.",
      sendCopy: true,
      attachPdf: true,
      files: [],
      baseUrl: "https://worqtra.example",
    });
    assert.equal(result.delivery, "STUBBED");
    assert.match(result.link, /\/portal\/.+\/quotes\//);
    const quote = await prisma.estimate.findUnique({ where: { id: quoteId } });
    assert.equal(quote?.status, "SENT");
    const logged = await prisma.message.count({ where: { documentId: quoteId, kind: "ESTIMATE" } });
    assert.equal(logged, 2);
  });

  it("marks an invoice sent and rejects an invalid address", async () => {
    await prisma.estimate.update({ where: { id: quoteId }, data: { status: "APPROVED" } });
    const invoice = await createInvoiceFromEstimate(admin, quoteId);
    assert.ok(invoice);
    invoiceId = invoice.id;
    await assert.rejects(
      () =>
        sendInvoiceEmail(admin, invoiceId, {
          to: "not-an-email",
          subject: "Invoice",
          message: "Please pay.",
          sendCopy: false,
          attachPdf: false,
          files: [],
          baseUrl: "https://worqtra.example",
        }),
      /not a valid email/,
    );
    const result = await sendInvoiceEmail(admin, invoiceId, {
      to: `riley@${tag}.test`,
      subject: "Invoice from Send Co",
      message: "Please review this invoice.",
      sendCopy: false,
      attachPdf: true,
      files: [],
      baseUrl: "https://worqtra.example",
    });
    assert.equal(result.delivery, "STUBBED");
    assert.match(result.link, /\/portal\/.+\/invoices\//);
    const saved = await prisma.invoice.findUnique({ where: { id: invoiceId } });
    assert.equal(saved?.status, "SENT");
  });
});
