import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { prisma } from "../src/lib/db";
import { ForbiddenError, type Viewer } from "../src/lib/guards";
import { SESSION_COOKIE, signSession } from "../src/lib/jwt";
import { paymentMethodLines } from "../src/lib/payment-methods";
import { platformFeeCents } from "../src/lib/platform-fee";
import { connectCheckoutRequest } from "../src/lib/stripe-connect";
import { hashPassword } from "../src/lib/password";
import { saveClient } from "../src/server/clients";
import { createInvoiceConnectCheckout, recordConnectPayment, savePaymentMethods, startConnectOnboarding } from "../src/server/invoice-payments";
import { getInvoice, payInvoiceByToken, recordPayment, saveInvoice } from "../src/server/invoices";
import { invoicePdfForViewer } from "../src/server/pdf-docs";
import { sendInvoiceEmail } from "../src/server/send-document";
import { updatePlatformFee } from "../src/server/platform-settings";
import { inflateSync } from "node:zlib";

const tag = `pay-${Date.now()}`;
let companyId = "";
let admin: Viewer;
let manager: Viewer;
let tech: Viewer;
let owner: Viewer;
let helper: Viewer;
let invoiceId = "";
let publicToken = "";
let portalToken = "";

function pdfText(buffer: Buffer) {
  const raw = buffer.toString("latin1");
  const parts = [raw];
  const streamPattern = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamPattern.exec(raw))) {
    try {
      parts.push(inflateSync(Buffer.from(match[1], "latin1")).toString("latin1"));
    } catch {
      parts.push(match[1]);
    }
  }
  const decoded = parts.join("\n");
  const hex = [...decoded.matchAll(/<([0-9A-Fa-f]+)>/g)].map((item) => Buffer.from(item[1], "hex").toString("latin1"));
  return `${decoded}\n${hex.join("")}`;
}

before(async () => {
  const passwordHash = await hashPassword("pay-pass");
  const company = await prisma.company.create({
    data: { name: `Pay Co ${tag}`, slug: `pay-${tag}`, email: `office@${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  companyId = company.id;
  const adminUser = await prisma.user.create({ data: { companyId, name: "Ada", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" } });
  const managerUser = await prisma.user.create({ data: { companyId, name: "Mo", email: `mo@${tag}.test`, passwordHash, role: "MANAGER" } });
  const techUser = await prisma.user.create({ data: { companyId, name: "Ty", email: `ty@${tag}.test`, passwordHash, role: "TECHNICIAN" } });
  const ownerUser = await prisma.user.create({ data: { name: "Owner", email: `owner@${tag}.test`, passwordHash, role: "MASTER", isMasterOwner: true } });
  const helperUser = await prisma.user.create({ data: { name: "Helper", email: `helper@${tag}.test`, passwordHash, role: "MASTER", masterPermissions: { revenue: true } } });
  admin = { userId: adminUser.id, role: "ADMIN", companyId, name: "Ada", email: adminUser.email };
  manager = { userId: managerUser.id, role: "MANAGER", companyId, name: "Mo", email: managerUser.email };
  tech = { userId: techUser.id, role: "TECHNICIAN", companyId, name: "Ty", email: techUser.email };
  owner = { userId: ownerUser.id, role: "MASTER", companyId: null, name: "Owner", email: ownerUser.email, isMasterOwner: true };
  helper = { userId: helperUser.id, role: "MASTER", companyId: null, name: "Helper", email: helperUser.email, isMasterOwner: false, masterPermissions: { companies: true, supportMode: true, vendors: true, workOrders: true, clientPricing: true, promos: true, revenue: true, metrics: true, manageTeam: false } };
  const client = await saveClient(admin, { name: "Pat Client", email: `pat@${tag}.test`, phone: "5125550100" });
  assert.ok(client);
  portalToken = client.portalToken || "";
  const invoice = await saveInvoice(admin, {
    clientId: client.id,
    title: "Paint",
    issueDate: "2026-12-28",
    dueDate: "2027-01-11",
    taxPercent: 0,
    discountType: "NONE",
    lines: [{ description: "Paint", quantity: 1, unitPriceCents: 100000, taxable: false }],
  });
  assert.ok(invoice);
  invoiceId = invoice.id;
  publicToken = invoice.publicToken;
  await prisma.invoice.update({ where: { id: invoice.id }, data: { status: "SENT", sentAt: new Date() } });
});

after(async () => {
  await prisma.payment.deleteMany({ where: { companyId } });
  await prisma.message.deleteMany({ where: { companyId } });
  await prisma.invoiceLine.deleteMany({ where: { invoice: { companyId } } });
  await prisma.invoice.deleteMany({ where: { companyId } });
  await prisma.estimateLine.deleteMany({ where: { estimate: { companyId } } });
  await prisma.estimate.deleteMany({ where: { companyId } });
  await prisma.client.deleteMany({ where: { companyId } });
  await prisma.user.deleteMany({ where: { OR: [{ companyId }, { email: { contains: tag } }] } });
  await prisma.company.deleteMany({ where: { id: companyId } });
  await prisma.$disconnect();
});

describe("invoice payment methods and Stripe Connect", () => {
  it("lets admin and manager save PayPal, Venmo, Cash App, Zelle, and instructions, with no custom Stripe link", async () => {
    const saved = await savePaymentMethods(manager, {
      paypalLink: "line-remodeling",
      venmoHandle: "@line-remodeling",
      cashAppTag: "$LineRemodeling",
      zelleInfo: "billing@lineremodeling.test",
      paymentInstructions: "Include invoice # in memo",
      acceptCash: true,
      acceptCheck: true,
      checkPayableTo: "Pay Co LLC, 100 Main St",
    });
    assert.equal(saved.paypalLink, "https://paypal.me/line-remodeling");
    assert.equal(saved.acceptCash, true);
    assert.equal(saved.acceptCheck, true);
    assert.equal(saved.checkPayableTo, "Pay Co LLC, 100 Main St");
    assert.equal(saved.venmoHandle, "line-remodeling");
    assert.equal(saved.cashAppTag, "$LineRemodeling");
    assert.equal(saved.zelleInfo, "billing@lineremodeling.test");
    assert.equal("stripePaymentLink" in saved, false);
    await assert.rejects(() => savePaymentMethods(tech, { paypalLink: "x" }));

    const health = await fetch("http://127.0.0.1:43123/api/health").catch(() => null);
    if (!health?.ok) assert.fail("The app must be running on port 43123 to verify payment settings permissions.");
    const techCookie = `${SESSION_COOKIE}=${await signSession(tech.userId, "TECHNICIAN")}`;
    const blocked = await fetch("http://127.0.0.1:43123/api/settings/payments", {
      method: "POST",
      headers: { cookie: techCookie, "content-type": "application/json" },
      body: JSON.stringify({ paypalLink: "nope" }),
    });
    assert.equal(blocked.status, 403);
    const settings = await fetch("http://127.0.0.1:43123/settings", { headers: { cookie: `${SESSION_COOKIE}=${await signSession(admin.userId, "ADMIN")}` } });
    const html = await settings.text();
    assert.match(html, /Invoice Payment Methods/);
    assert.match(html, /Accept Cash/);
    assert.match(html, /Accept Check/);
    assert.equal(html.includes("custom Stripe"), false);
    assert.equal(/name="stripe/i.test(html), false);
  });

  it("renders configured payment methods on invoice detail, portal, PDF, and email without Worqtra branding", async () => {
    const invoice = await getInvoice(admin, invoiceId);
    assert.ok(invoice);
    const lines = paymentMethodLines(invoice!.company, `http://127.0.0.1:43123/portal/${portalToken}/invoices/${invoiceId}`);
    assert.equal(lines.some((line) => line.includes("paypal.me")), true);
    const pdf = await invoicePdfForViewer(admin, invoiceId);
    assert.ok(pdf);
    const text = pdfText(pdf!);
    assert.match(text, /paypal\.me|PayPal|PAYMENT OPTIONS/i);
    assert.equal(text.includes("Worqtra"), false);

    await sendInvoiceEmail(admin, invoiceId, {
      to: `pat@${tag}.test`,
      subject: `Invoice from Pay Co ${tag}`,
      message: "Please pay this invoice.",
      attachPdf: false,
      sendCopy: false,
      files: [],
      baseUrl: "http://127.0.0.1:43123",
    });
    const logged = await prisma.message.findFirst({ where: { companyId, kind: "INVOICE" }, orderBy: { createdAt: "desc" } });
    assert.ok(logged);

    const health = await fetch("http://127.0.0.1:43123/api/health").catch(() => null);
    if (!health?.ok) assert.fail("The app must be running on port 43123 to verify invoice payment rendering.");
    const adminCookie = `${SESSION_COOKIE}=${await signSession(admin.userId, "ADMIN")}`;
    const detail = await fetch(`http://127.0.0.1:43123/invoices/${invoiceId}`, { headers: { cookie: adminCookie } });
    const detailHtml = await detail.text();
    assert.match(detailHtml, /Client Payment Options/);
    assert.match(detailHtml, /PayPal/);
    const portal = await fetch(`http://127.0.0.1:43123/portal/${portalToken}/invoices/${invoiceId}`);
    const portalHtml = await portal.text();
    assert.match(portalHtml, /PayPal/);
    assert.match(portalHtml, /Venmo/);
    assert.match(portalHtml, /Cash App/);
    assert.match(portalHtml, /Zelle/);
    assert.equal(portalHtml.includes("Worqtra"), false);
    const share = await fetch(`http://127.0.0.1:43123/p/i/${publicToken}`);
    const shareHtml = await share.text();
    assert.match(shareHtml, /PayPal/);
    assert.match(shareHtml, /Cash accepted/);
    assert.match(shareHtml, /Make checks payable to/);
    assert.equal(shareHtml.includes("Worqtra"), false);
    assert.equal(shareHtml.includes("simulated"), false);
    assert.equal(shareHtml.includes("Name on the payment"), false);
    assert.equal(portalHtml.includes("simulated"), false);
    assert.equal(portalHtml.includes("Name on the payment"), false);
  });

  it("shows a contact message when no payment methods are configured, and blocks public fake card payments", async () => {
    await prisma.company.update({
      where: { id: companyId },
      data: { paypalLink: null, venmoHandle: null, cashAppTag: null, zelleInfo: null, paymentInstructions: null, acceptCash: false, acceptCheck: false, stripeConnectStatus: "NOT_CONNECTED", stripeConnectChargesEnabled: false },
    });
    const health = await fetch("http://127.0.0.1:43123/api/health").catch(() => null);
    if (!health?.ok) assert.fail("The app must be running on port 43123 to verify public invoice payment lockdown.");
    const share = await fetch(`http://127.0.0.1:43123/p/i/${publicToken}`);
    const shareHtml = await share.text();
    assert.match(shareHtml, /Contact[\s\S]*for payment options/);
    assert.match(shareHtml, new RegExp(`Pay Co ${tag}`));
    assert.equal(shareHtml.includes("simulated"), false);
    assert.equal(shareHtml.includes("Name on the payment"), false);
    const portal = await fetch(`http://127.0.0.1:43123/portal/${portalToken}/invoices/${invoiceId}`);
    const portalHtml = await portal.text();
    assert.match(portalHtml, /Contact[\s\S]*for payment options/);
    assert.match(portalHtml, new RegExp(`Pay Co ${tag}`));
    assert.equal(portalHtml.includes("simulated"), false);

    await assert.rejects(
      () => payInvoiceByToken(publicToken, { amountCents: 1000, payerName: "Pat Client", baseUrl: "http://127.0.0.1:43123" }),
      /Card checkout is not available/,
    );
    const unpaid = await prisma.invoice.findUnique({ where: { id: invoiceId } });
    assert.equal(unpaid?.status === "PAID", false);
    assert.equal(unpaid?.amountPaidCents, 0);

    await recordPayment(admin, invoiceId, { amountCents: 1000, method: "CHECK", receivedAt: "2026-12-28", reference: "1001" });
    const partial = await prisma.invoice.findUnique({ where: { id: invoiceId } });
    assert.equal(partial?.amountPaidCents, 1000);
    await assert.rejects(() => recordPayment(tech, invoiceId, { amountCents: 1000, method: "CASH", receivedAt: "2026-12-28" }));

    await prisma.company.update({
      where: { id: companyId },
      data: {
        paypalLink: "https://paypal.me/line-remodeling",
        venmoHandle: "line-remodeling",
        cashAppTag: "$LineRemodeling",
        zelleInfo: "billing@lineremodeling.test",
        paymentInstructions: "Include invoice # in memo",
        acceptCash: true,
        acceptCheck: true,
        checkPayableTo: "Pay Co LLC, 100 Main St",
      },
    });
  });

  it("records cash and check payments with method and check number, and enforces per-client card defaults", async () => {
    const client = await prisma.client.findFirst({ where: { companyId, email: `pat@${tag}.test` } });
    assert.ok(client);
    await prisma.client.update({ where: { id: client!.id }, data: { allowCardPayments: false } });
    const invoice = await saveInvoice(admin, {
      clientId: client!.id,
      title: "No card job",
      issueDate: "2026-12-28",
      dueDate: "2027-01-11",
      taxPercent: 0,
      discountType: "NONE",
      lines: [{ description: "Labor", quantity: 1, unitPriceCents: 5000, taxable: false }],
    });
    assert.ok(invoice);
    assert.equal(invoice!.allowCardPayments, false);
    await prisma.invoice.update({ where: { id: invoice!.id }, data: { status: "SENT", sentAt: new Date() } });

    await recordPayment(manager, invoice!.id, { amountCents: 2000, method: "CASH", receivedAt: "2026-12-28", reference: "cash-1" });
    await recordPayment(admin, invoice!.id, { amountCents: 3000, method: "CHECK", receivedAt: "2026-12-28", reference: "1042" });
    const payments = await prisma.payment.findMany({ where: { invoiceId: invoice!.id }, orderBy: { createdAt: "asc" } });
    assert.equal(payments[0]?.method, "CASH");
    assert.equal(payments[0]?.reference, "cash-1");
    assert.equal(payments[1]?.method, "CHECK");
    assert.equal(payments[1]?.reference, "1042");

    await prisma.company.update({
      where: { id: companyId },
      data: { stripeConnectAccountId: "acct_test_connect", stripeConnectStatus: "CONNECTED", stripeConnectChargesEnabled: true },
    });
    await prisma.invoice.update({ where: { id: invoiceId }, data: { allowCardPayments: false } });
    const health = await fetch("http://127.0.0.1:43123/api/health").catch(() => null);
    if (!health?.ok) assert.fail("The app must be running on port 43123 to verify card payment lockdown.");
    const share = await fetch(`http://127.0.0.1:43123/p/i/${publicToken}`);
    const shareHtml = await share.text();
    assert.equal(shareHtml.includes("Pay Now (Card / ACH)"), false);
    const portal = await fetch(`http://127.0.0.1:43123/portal/${portalToken}/invoices/${invoiceId}`);
    assert.equal((await portal.text()).includes("Pay Now (Card / ACH)"), false);
    const blocked = await fetch(`http://127.0.0.1:43123/api/portal/invoices/${invoiceId}/pay`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: publicToken }),
    });
    assert.equal(blocked.status, 403);
    assert.match(((await blocked.json()) as { error?: string }).error ?? "", /Card payments are disabled for this invoice/);

    await prisma.invoice.update({ where: { id: invoiceId }, data: { allowCardPayments: true } });
    await prisma.company.update({
      where: { id: companyId },
      data: { stripeConnectAccountId: null, stripeConnectStatus: "NOT_CONNECTED", stripeConnectChargesEnabled: false },
    });
    await prisma.client.update({ where: { id: client!.id }, data: { allowCardPayments: true } });
  });

  it("calculates platform fees and lets only the Owner Master change the rate", async () => {
    assert.equal(platformFeeCents(100000, 100, 0), 1000);
    assert.equal(platformFeeCents(100000, 100, 50), 1050);
    assert.equal(platformFeeCents(100, 1000, 500), 99);
    await updatePlatformFee(owner, { invoicePlatformFeeBps: 150, invoicePlatformFeeFlatCents: 25 });
    await assert.rejects(() => updatePlatformFee(helper, { invoicePlatformFeeBps: 200, invoicePlatformFeeFlatCents: 0 }), (error: unknown) => error instanceof ForbiddenError);
    const health = await fetch("http://127.0.0.1:43123/api/health").catch(() => null);
    if (!health?.ok) assert.fail("The app must be running on port 43123 to verify Owner-only fee updates.");
    const helperCookie = `${SESSION_COOKIE}=${await signSession(helper.userId, "MASTER")}`;
    const blocked = await fetch("http://127.0.0.1:43123/api/master/revenue/fee", {
      method: "POST",
      headers: { cookie: helperCookie, "content-type": "application/json" },
      body: JSON.stringify({ percent: 2, flat: 0 }),
    });
    assert.equal(blocked.status, 403);
    await updatePlatformFee(owner, { invoicePlatformFeeBps: 100, invoicePlatformFeeFlatCents: 0 });
  });

  it("builds a Direct Charge checkout payload and records Connect payments idempotently", async () => {
    const params = connectCheckoutRequest({
      invoiceId,
      companyId,
      number: "1001",
      companyName: `Pay Co ${tag}`,
      amountCents: 100000,
      feeCents: 1000,
      successUrl: "http://127.0.0.1:43123/success",
      cancelUrl: "http://127.0.0.1:43123/cancel",
    });
    assert.deepEqual((params as { payment_method_types?: string[] }).payment_method_types, ["card", "us_bank_account"]);
    assert.equal(params.payment_intent_data?.application_fee_amount, 1000);
    assert.equal(params.metadata?.invoiceId, invoiceId);

    const onboard = await startConnectOnboarding(admin, "http://127.0.0.1:43123");
    if (!process.env.STRIPE_SECRET_KEY) {
      assert.equal(onboard.configured, false);
      assert.match(onboard.notice ?? "", /platform payments are enabled/);
    }

    await prisma.company.update({
      where: { id: companyId },
      data: { stripeConnectAccountId: "acct_test_connect", stripeConnectStatus: "CONNECTED", stripeConnectChargesEnabled: true },
    });
    if (!process.env.STRIPE_SECRET_KEY) {
      await assert.rejects(() => createInvoiceConnectCheckout({ invoiceId, token: publicToken, baseUrl: "http://127.0.0.1:43123" }));
    }

    const first = await recordConnectPayment({ invoiceId, amountCents: 100000, sessionId: `cs_${tag}`, paymentIntentId: `pi_${tag}`, feeCents: 1000 });
    const second = await recordConnectPayment({ invoiceId, amountCents: 100000, sessionId: `cs_${tag}`, paymentIntentId: `pi_${tag}`, feeCents: 1000 });
    assert.ok(first);
    assert.equal(second?.id, first?.id);
    const paid = await prisma.invoice.findUnique({ where: { id: invoiceId } });
    assert.equal(paid?.status, "PAID");
    assert.equal(paid?.platformFeeCents, 1000);
    assert.equal(await prisma.payment.count({ where: { invoiceId, reference: `cs_${tag}` } }), 1);

    const webhook = await fetch("http://127.0.0.1:43123/api/webhooks/stripe-connect", { method: "POST", body: "{}" });
    if (!process.env.STRIPE_SECRET_KEY) {
      assert.equal(webhook.status, 200);
      assert.equal((await webhook.json() as { mode?: string }).mode, "stub");
    }
  });
});
