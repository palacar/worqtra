import "dotenv/config";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { inflateSync } from "node:zlib";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import { quoteEmailDraft, invoiceEmailDraft } from "../src/lib/email-templates";
import type { Viewer } from "../src/lib/guards";
import { addDateKey, todayKey } from "../src/lib/dates";
import {
  clientFromHeader,
  documentEmail,
  portalDocumentEmail,
  portalMagicLinkEmail,
} from "../src/lib/mail";
import { saveClient } from "../src/server/clients";
import { saveEstimate } from "../src/server/estimates";
import { createInvoiceFromEstimate } from "../src/server/invoices";
import { estimatePdfForViewer, invoicePdfForViewer } from "../src/server/pdf-docs";

const tag = `label-${Date.now()}`;
const companyName = `Harbor Remodel ${tag}`;
const companyIds: string[] = [];
const clientFacingRoots = [
  "src/app/not-found.tsx",
  "src/app/p",
  "src/app/portal",
  "src/app/api/p",
  "src/components/portal-shell.tsx",
  "src/components/company-brand-mark.tsx",
  "src/components/logo-form.tsx",
  "src/components/portal-login-form.tsx",
  "src/components/portal-quote-actions.tsx",
  "src/components/portal-search.tsx",
  "src/components/portal-request-form.tsx",
  "src/components/document-paper.tsx",
  "src/components/public-forms.tsx",
  "src/lib/pdf.ts",
  "src/lib/mail.ts",
  "src/lib/email-templates.ts",
  "src/server/pdf-docs.ts",
  "src/server/send-document.ts",
  "src/server/portal-auth.ts",
];

function viewer(userId: string, role: Viewer["role"], companyId: string, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

function walkFiles(target: string): string[] {
  const full = path.join(process.cwd(), target);
  const stats = statSync(full);
  if (stats.isFile()) return [full];
  return readdirSync(full).flatMap((entry) => walkFiles(path.join(target, entry)));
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
  const literals = [...decoded.matchAll(/\((?:\\.|[^\\)])*\)/g)].map((item) =>
    item[0]
      .slice(1, -1)
      .replace(/\\([nrt\\()])/g, (_, char: string) => ({ n: "\n", r: "\r", t: "\t", "\\": "\\", "(": "(", ")": ")" })[char] ?? char),
  );
  const hex = [...decoded.matchAll(/<([0-9A-Fa-f]+)>/g)].map((item) => Buffer.from(item[1], "hex").toString("latin1"));
  return `${decoded}\n${literals.join("")}\n${hex.join("")}`;
}

function assertWhiteLabel(label: string, content: string) {
  assert.match(content, new RegExp(companyName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.doesNotMatch(content, /worqtra/i, `${label} still mentions Worqtra`);
}

let admin: Viewer;
let quoteId = "";
let invoiceId = "";

before(async () => {
  const passwordHash = await hash("label-test", 4);
  const company = await prisma.company.create({
    data: {
      name: companyName,
      slug: `label-${tag}`,
      email: `office@${tag}.test`,
      phone: "555-0100",
      addressLine: "100 Harbor Ave",
      city: "Austin",
      state: "TX",
      postalCode: "78701",
      subscriptionStatus: "ACTIVE",
    },
  });
  companyIds.push(company.id);
  await prisma.user.create({
    data: { id: `${tag}-admin`, companyId: company.id, name: "Ada Admin", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
  });
  admin = viewer(`${tag}-admin`, "ADMIN", company.id, "Ada");
  const client = await saveClient(admin, { name: "Riley Client", email: `riley@${tag}.test`, phone: "", notes: "" });
  assert.ok(client);
  const quote = await saveEstimate(admin, {
    clientId: client.id,
    propertyId: null,
    title: "Kitchen refresh",
    issueDate: todayKey(),
    expiryDate: addDateKey(todayKey(), 14),
    taxPercent: 0,
    discountType: "NONE",
    notes: "Thank you for the opportunity.",
    terms: "",
    internalNote: "",
    lines: [{ description: "Cabinets", quantity: 1, unitPriceCents: 24000, taxable: false }],
  });
  assert.ok(quote);
  quoteId = quote.id;
  await prisma.estimate.update({ where: { id: quoteId }, data: { status: "APPROVED" } });
  const invoice = await createInvoiceFromEstimate(admin, quoteId);
  assert.ok(invoice);
  invoiceId = invoice.id;
});

after(async () => {
  await prisma.invoiceLine.deleteMany({ where: { invoice: { companyId: { in: companyIds } } } });
  await prisma.invoice.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.estimateLine.deleteMany({ where: { estimate: { companyId: { in: companyIds } } } });
  await prisma.estimate.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("client-facing white label", () => {
  it("keeps estimate and invoice PDFs on the company brand", async () => {
    const estimatePdf = await estimatePdfForViewer(admin, quoteId);
    const invoicePdf = await invoicePdfForViewer(admin, invoiceId);
    assert.ok(estimatePdf);
    assert.ok(invoicePdf);
    assertWhiteLabel("estimate PDF", pdfHaystack(estimatePdf));
    assertWhiteLabel("invoice PDF", pdfHaystack(invoicePdf));
    assert.match(pdfHaystack(estimatePdf), /100 Harbor Ave|Austin/);
    assert.match(pdfHaystack(invoicePdf), /555-0100|office@/);
  });

  it("keeps quote, invoice, and magic-link email content on the company brand", () => {
    const quoteDraft = quoteEmailDraft(
      {
        name: companyName,
        email: `office@${tag}.test`,
        quoteEmailSubject: null,
        quoteEmailBody: null,
        invoiceEmailSubject: null,
        invoiceEmailBody: null,
      },
      { clientName: "Riley Client", number: "Q-1001", totalCents: 24000, issueDate: new Date() },
    );
    const invoiceDraft = invoiceEmailDraft(
      {
        name: companyName,
        email: `office@${tag}.test`,
        quoteEmailSubject: null,
        quoteEmailBody: null,
        invoiceEmailSubject: null,
        invoiceEmailBody: null,
      },
      { clientName: "Riley Client", number: "INV-1001", totalCents: 24000, issueDate: new Date(), dueDate: new Date() },
    );
    const quoteMail = portalDocumentEmail({
      message: quoteDraft.defaultMessage,
      link: "https://example.test/portal/token/quotes/1",
      buttonLabel: "View quote in Client Portal",
      company: companyName,
    });
    const invoiceMail = portalDocumentEmail({
      message: invoiceDraft.defaultMessage,
      link: "https://example.test/portal/token/invoices/1",
      buttonLabel: "View invoice in Client Portal",
      company: companyName,
    });
    const fallbackMail = documentEmail({
      company: companyName,
      docLabel: "estimate",
      number: "Q-1001",
      total: "$240.00",
      link: "https://example.test/p/e/token",
    });
    const magic = portalMagicLinkEmail(companyName, "https://example.test/portal/auth?token=abc");
    const from = clientFromHeader(companyName);
    const displayName = from.match(/^"([^"]+)"/)?.[1] ?? "";

    for (const [label, content] of [
      ["quote subject", quoteDraft.defaultSubject],
      ["quote body", `${quoteMail.html}\n${quoteMail.text}`],
      ["invoice subject", invoiceDraft.defaultSubject],
      ["invoice body", `${invoiceMail.html}\n${invoiceMail.text}`],
      ["legacy document email", `${fallbackMail.html}\n${fallbackMail.text}`],
      ["magic link", `${magic.subject}\n${magic.html}\n${magic.text}`],
    ] as const) {
      assertWhiteLabel(label, content);
    }
    assert.equal(displayName, companyName);
    assert.doesNotMatch(displayName, /worqtra/i);
    assert.doesNotMatch(from, /worqtra/i);
  });

  it("keeps client portal and public document views free of the platform name", () => {
    const files = clientFacingRoots.flatMap((root) => walkFiles(root));
    assert.ok(files.length > 8);
    const portalShell = readFileSync(path.join(process.cwd(), "src/components/portal-shell.tsx"), "utf8");
    const loginPage = readFileSync(path.join(process.cwd(), "src/app/portal/login/page.tsx"), "utf8");
    assert.match(portalShell, /companyName/);
    assert.match(loginPage, /Client [Pp]ortal/);
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      assert.doesNotMatch(source, /worqtra/i, `${path.relative(process.cwd(), file)} still mentions Worqtra`);
    }
  });
});
