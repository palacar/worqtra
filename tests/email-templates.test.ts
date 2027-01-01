import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import { AuthError, type Viewer } from "../src/lib/guards";
import {
  DEFAULT_INVOICE_EMAIL_BODY,
  DEFAULT_INVOICE_EMAIL_SUBJECT,
  DEFAULT_QUOTE_EMAIL_BODY,
  DEFAULT_QUOTE_EMAIL_SUBJECT,
  invoiceEmailDraft,
  quoteEmailDraft,
  renderEmailTemplate,
} from "../src/lib/email-templates";
import { getSettings, resetEmailTemplate, updateEmailTemplates, updateSettings } from "../src/server/settings";

const tag = `tmpl-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

let adminA: Viewer;
let managerA: Viewer;
let techA: Viewer;
let adminB: Viewer;

before(async () => {
  const passwordHash = await hash("template-test", 4);
  const companyA = await prisma.company.create({
    data: { name: `Alpha ${tag}`, slug: `alpha-${tag}`, email: `office@alpha-${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  const companyB = await prisma.company.create({
    data: { name: `Beta ${tag}`, slug: `beta-${tag}`, email: `office@beta-${tag}.test`, subscriptionStatus: "ACTIVE" },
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
});

after(async () => {
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("company email templates", () => {
  it("renders merge placeholders and falls back to the standardized defaults", () => {
    const rendered = renderEmailTemplate("Hi {{client_name}} from {{company_name}} · {{total}} · {{due_date}}", {
      client_name: "Riley",
      company_name: "Alpha",
      company_email: "office@alpha.test",
      total: "$180.00",
      date: "Dec 22, 2026",
      number: "Q-1001",
      due_date: "Jan 5, 2027",
    });
    assert.equal(rendered, "Hi Riley from Alpha · $180.00 · Jan 5, 2027");

    const quote = quoteEmailDraft(
      {
        name: "Alpha Remodel",
        email: "office@alpha.test",
        quoteEmailSubject: null,
        quoteEmailBody: "  ",
        invoiceEmailSubject: null,
        invoiceEmailBody: null,
      },
      { clientName: "Riley Client", number: "1001", totalCents: 18000, issueDate: new Date("2026-12-22T18:00:00.000Z") },
    );
    assert.equal(quote.defaultSubject, "Quote #1001 from Alpha Remodel - Dec 22, 2026");
    assert.match(quote.defaultMessage, /Hi Riley Client/);
    assert.match(quote.defaultMessage, /\$180\.00/);
    assert.match(quote.defaultMessage, /office@alpha\.test/);
    assert.equal(
      renderEmailTemplate(DEFAULT_QUOTE_EMAIL_SUBJECT, {
        client_name: "Riley Client",
        company_name: "Alpha Remodel",
        company_email: "office@alpha.test",
        total: "$180.00",
        date: "Dec 22, 2026",
        number: "1001",
        due_date: "",
      }),
      quote.defaultSubject,
    );
    assert.ok(DEFAULT_QUOTE_EMAIL_BODY.includes("{{client_name}}"));
    assert.ok(DEFAULT_INVOICE_EMAIL_SUBJECT.includes("{{number}}"));
    assert.ok(DEFAULT_INVOICE_EMAIL_BODY.includes("{{due_date}}"));

    const invoice = invoiceEmailDraft(
      {
        name: "Alpha Remodel",
        email: "office@alpha.test",
        quoteEmailSubject: null,
        quoteEmailBody: null,
        invoiceEmailSubject: null,
        invoiceEmailBody: null,
      },
      {
        clientName: "Riley Client",
        number: "2002",
        totalCents: 25000,
        issueDate: new Date("2026-12-22T18:00:00.000Z"),
        dueDate: new Date("2027-01-05T18:00:00.000Z"),
      },
    );
    assert.equal(invoice.defaultSubject, "Invoice #2002 from Alpha Remodel - Dec 22, 2026");
    assert.match(invoice.defaultMessage, /due Jan 5, 2027/);
  });

  it("saves a company template, renders it, and keeps the other company unchanged", async () => {
    const saved = await updateEmailTemplates(adminA, {
      quoteEmailSubject: "Hello {{client_name}}, quote {{number}}",
      quoteEmailBody: "{{company_name}} quote {{number}} for {{total}} on {{date}}. {{company_email}}",
      invoiceEmailSubject: "Invoice {{number}} due {{due_date}}",
      invoiceEmailBody: "Hi {{client_name}}, pay {{total}} by {{due_date}}. {{company_email}}",
    });
    assert.equal(saved.id, adminA.companyId);
    assert.equal(saved.quoteEmailSubject, "Hello {{client_name}}, quote {{number}}");

    const loaded = await getSettings(adminA);
    assert.ok(loaded.company && "quoteEmailBody" in loaded.company);
    assert.equal(loaded.company.quoteEmailBody, "{{company_name}} quote {{number}} for {{total}} on {{date}}. {{company_email}}");

    const draft = quoteEmailDraft(loaded.company, {
      clientName: "Riley Client",
      number: "1044",
      totalCents: 9900,
      issueDate: new Date("2026-12-22T18:00:00.000Z"),
    });
    assert.equal(draft.defaultSubject, "Hello Riley Client, quote 1044");
    assert.match(draft.defaultMessage, /Alpha .* quote 1044 for \$99\.00 on Dec 22, 2026/);

    const other = await getSettings(adminB);
    assert.ok(other.company && "quoteEmailSubject" in other.company);
    assert.equal(other.company.quoteEmailSubject, null);
    assert.equal(other.company.quoteEmailBody, null);
    assert.equal(other.company.invoiceEmailSubject, null);
    assert.equal(other.company.invoiceEmailBody, null);

    await updateEmailTemplates(managerA, {
      quoteEmailSubject: "Manager quote {{number}}",
      quoteEmailBody: "Manager body for {{client_name}}",
      invoiceEmailSubject: "Manager invoice {{number}}",
      invoiceEmailBody: "Due {{due_date}}",
    });
    const afterManager = await prisma.company.findUnique({ where: { id: adminA.companyId! } });
    assert.equal(afterManager?.quoteEmailSubject, "Manager quote {{number}}");
    const stillOther = await prisma.company.findUnique({ where: { id: adminB.companyId! } });
    assert.equal(stillOther?.quoteEmailSubject, null);

    await assert.rejects(() => updateEmailTemplates(techA, { quoteEmailSubject: "Nope" }), AuthError);
    const techSettings = await getSettings(techA);
    assert.equal(techSettings.company?.id, adminA.companyId);
    await assert.rejects(
      () =>
        updateSettings(
          managerA,
          {
            name: "Hijack",
            email: "hijack@example.test",
            brandColor: "#112233",
            defaultTaxPercent: 0,
          },
          null,
        ),
      AuthError,
    );

    await resetEmailTemplate(adminA, "quote");
    const reset = await prisma.company.findUnique({ where: { id: adminA.companyId! } });
    assert.equal(reset?.quoteEmailSubject, null);
    assert.equal(reset?.quoteEmailBody, null);
    assert.equal(reset?.invoiceEmailSubject, "Manager invoice {{number}}");
  });
});
