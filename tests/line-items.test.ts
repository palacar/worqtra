import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { inflateSync } from "node:zlib";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { addDateKey, todayKey } from "../src/lib/dates";
import { saveClient, addProperty } from "../src/server/clients";
import { decideEstimate, getEstimate, saveEstimate } from "../src/server/estimates";
import { createInvoiceFromEstimate, getInvoice, saveInvoice } from "../src/server/invoices";
import { applyQuoteTemplate, saveQuoteTemplate } from "../src/server/quote-templates";
import { estimatePdfForViewer, invoicePdfForViewer } from "../src/server/pdf-docs";

const tag = `lines-${Date.now()}`;
const companyIds: string[] = [];
const details = "Labor:\n• Protect floors and mask trim.\n\nMaterials:\n• Interior paint and primer.";

function viewer(userId: string, role: Viewer["role"], companyId: string, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

function pdfHaystack(buffer: Buffer) {
  const raw = buffer.toString("latin1");
  const parts = [raw];
  const streamPattern = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamPattern.exec(raw))) {
    const chunk = Buffer.from(match[1], "latin1");
    try {
      parts.push(inflateSync(chunk).toString("latin1"));
    } catch {
      parts.push(match[1]);
    }
  }
  const decoded = parts.join("\n");
  const hex = [...decoded.matchAll(/<([0-9A-Fa-f]+)>/g)].map((item) => Buffer.from(item[1], "hex").toString("latin1"));
  return `${decoded}\n${hex.join("")}`;
}

let admin: Viewer;
let tech: Viewer;
let clientId = "";
let propertyId = "";

before(async () => {
  const passwordHash = await hash("line-item-test", 4);
  const company = await prisma.company.create({
    data: { name: `Lines ${tag}`, slug: `lines-${tag}`, email: `office@${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(company.id);
  await prisma.user.createMany({
    data: [
      { id: `${tag}-admin`, companyId: company.id, name: "Ada", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
      { id: `${tag}-tech`, companyId: company.id, name: "Ty", email: `ty@${tag}.test`, passwordHash, role: "TECHNICIAN" },
    ],
  });
  admin = viewer(`${tag}-admin`, "ADMIN", company.id, "Ada");
  tech = viewer(`${tag}-tech`, "TECHNICIAN", company.id, "Ty");
  const client = await saveClient(admin, { name: "Riley Client", email: `riley@${tag}.test`, phone: "", notes: "" });
  clientId = client!.id;
  const property = await addProperty(admin, clientId, { label: "Home", line1: "12 Oak St", city: "Austin", state: "TX", postalCode: "78701" });
  propertyId = property!.id;
});

after(async () => {
  await prisma.invoiceLine.deleteMany({ where: { invoice: { companyId: { in: companyIds } } } });
  await prisma.invoice.deleteMany({ where: { companyId: { in: companyIds } } });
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

describe("line item name and description", () => {
  it("saves, edits, templates, invoices, and renders multi-line details", async () => {
    const quote = await saveEstimate(admin, {
      clientId,
      propertyId,
      title: "Interior paint",
      issueDate: todayKey(),
      expiryDate: addDateKey(todayKey(), 14),
      taxPercent: 0,
      discountType: "NONE",
      notes: "",
      terms: "",
      internalNote: "",
      lines: [{ description: "Full Interior Painting", details, quantity: 1, unitPriceCents: 250000, taxable: true }],
    });
    const saved = await getEstimate(admin, quote!.id);
    assert.equal(saved?.lines[0]?.description, "Full Interior Painting");
    assert.equal(saved?.lines[0]?.details, details);

    const edited = await saveEstimate(
      admin,
      {
        clientId,
        propertyId,
        title: "Interior paint",
        issueDate: todayKey(),
        expiryDate: addDateKey(todayKey(), 14),
        taxPercent: 0,
        discountType: "NONE",
        notes: "",
        terms: "",
        internalNote: "",
        lines: [{ description: "Full Interior Painting", details: `${details}\n• Touch-up kit.`, quantity: 1, unitPriceCents: 250000, taxable: true }],
      },
      quote!.id,
    );
    const reloaded = await getEstimate(admin, quote!.id);
    assert.match(reloaded?.lines[0]?.details ?? "", /Touch-up kit/);

    const template = await saveQuoteTemplate(admin, {
      name: "Paint package",
      title: "Interior paint",
      items: [{ name: "Full Interior Painting", description: details, quantity: 1, unitPriceCents: 250000, taxable: true }],
    });
    const imported = await applyQuoteTemplate(admin, quote!.id, template.id);
    assert.equal(imported.lines[0]?.description, "Full Interior Painting");
    assert.equal(imported.lines[0]?.details, details);

    await decideEstimate(admin, quote!.id, "APPROVED", "");
    const invoice = await createInvoiceFromEstimate(admin, quote!.id);
    assert.ok(invoice);
    const loadedInvoice = await getInvoice(admin, invoice.id);
    assert.equal(loadedInvoice?.lines[0]?.description, "Full Interior Painting");
    assert.equal(loadedInvoice?.lines[0]?.details, details);

    const invoiceEdit = await saveInvoice(
      admin,
      {
        clientId,
        propertyId,
        title: "Interior paint",
        issueDate: todayKey(),
        dueDate: addDateKey(todayKey(), 14),
        taxPercent: 0,
        discountType: "NONE",
        notes: "",
        terms: "",
        internalNote: "",
        lines: [{ description: "Full Interior Painting", details: "Updated invoice scope.", quantity: 1, unitPriceCents: 250000, taxable: true }],
      },
      invoice.id,
    );
    const editedInvoice = await getInvoice(admin, invoice.id);
    assert.equal(editedInvoice?.lines[0]?.details, "Updated invoice scope.");

    const estimatePdf = await estimatePdfForViewer(admin, quote!.id);
    const invoicePdf = await invoicePdfForViewer(admin, invoice.id);
    assert.ok(estimatePdf);
    assert.ok(invoicePdf);
    assert.match(pdfHaystack(estimatePdf), /Full Interior Painting/);
    assert.match(pdfHaystack(estimatePdf), /Protect floors/);
    assert.match(pdfHaystack(invoicePdf), /Updated invoice scope/);
    assert.doesNotMatch(pdfHaystack(estimatePdf), /Worqtra/);

    await assert.rejects(() => getEstimate(tech, quote!.id));
  });
});
