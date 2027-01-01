import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { prisma } from "../src/lib/db";
import { ForbiddenError, type Viewer } from "../src/lib/guards";
import { SESSION_COOKIE, signSession } from "../src/lib/jwt";
import { hashPassword } from "../src/lib/password";
import { decryptPayoutBank } from "../src/lib/payout-crypto";
import { DEFAULT_MASTER_PERMISSIONS } from "../src/lib/master-permissions";
import { acceptOpportunity, createAndSendOpportunity } from "../src/server/opportunities";
import { clearPayoutAccount, payoutAccountView, savePayoutAccount } from "../src/server/payout-accounts";
import { reviewVendor, saveVendorProfile, uploadVendorDocument } from "../src/server/vendor";
import {
  exportWeeklyPayoutCsv,
  getWeeklyPayoutRollup,
  listVendorPayoutHistory,
  recordManualPayout,
  sendMercuryPayout,
  sendStripeGlobalPayout,
} from "../src/server/vendor-payouts";

const tag = `pay-${Date.now()}`;
const companyIds: string[] = [];
const opportunityIds: string[] = [];
const userIds: string[] = [];

function viewer(user: { id: string; name: string; email: string; role: Viewer["role"]; companyId: string | null; isMasterOwner?: boolean; masterPermissions?: unknown }): Viewer {
  return {
    userId: user.id,
    role: user.role,
    companyId: user.companyId,
    name: user.name,
    email: user.email,
    isMasterOwner: user.isMasterOwner,
    masterPermissions: user.masterPermissions && typeof user.masterPermissions === "object" ? (user.masterPermissions as Viewer["masterPermissions"]) : undefined,
  };
}

let owner: Viewer;
let helper: Viewer;
let admin: Viewer;
let tech: Viewer;
let companyId = "";
let adminId = "";

async function enroll(companyAdmin: Viewer) {
  await saveVendorProfile(companyAdmin, { workNetworkOptIn: true, trades: ["Plumbing"], states: ["TX"], cities: ["Austin"], coiExpiresAt: "2027-12-31" });
  await uploadVendorDocument(companyAdmin, "w9", new File([Buffer.from("%PDF-1.4 w9")], "w9.pdf", { type: "application/pdf" }));
  await uploadVendorDocument(companyAdmin, "coi", new File([Buffer.from("%PDF-1.4 coi")], "coi.pdf", { type: "application/pdf" }), "2027-12-31");
    await reviewVendor(owner, companyAdmin.companyId!, { action: "APPROVE" });
}

before(async () => {
  const passwordHash = await hashPassword("payout-pass");
  const ownerUser = await prisma.user.create({
    data: { id: `${tag}-owner`, name: "Owner", email: `owner@${tag}.test`, passwordHash, role: "MASTER", isMasterOwner: true },
  });
  const helperUser = await prisma.user.create({
    data: {
      id: `${tag}-helper`,
      name: "Helper",
      email: `helper@${tag}.test`,
      passwordHash,
      role: "MASTER",
      isMasterOwner: false,
      masterPermissions: { ...DEFAULT_MASTER_PERMISSIONS, revenue: true },
    },
  });
  userIds.push(ownerUser.id, helperUser.id);
  owner = viewer({ ...ownerUser, isMasterOwner: true });
  helper = viewer({ ...helperUser, masterPermissions: { ...DEFAULT_MASTER_PERMISSIONS, revenue: true } });
  const company = await prisma.company.create({
    data: { name: `Payout Co ${tag}`, slug: `payout-${tag}`, email: `co@${tag}.test`, plan: "GROWTH", subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(company.id);
  companyId = company.id;
  const adminUser = await prisma.user.create({
    data: { companyId, name: "Admin", email: `admin@${tag}.test`, passwordHash, role: "ADMIN" },
  });
  const techUser = await prisma.user.create({
    data: { companyId, name: "Tech", email: `tech@${tag}.test`, passwordHash, role: "TECHNICIAN" },
  });
  adminId = adminUser.id;
  admin = viewer(adminUser);
  tech = viewer(techUser);
  await enroll(admin);
});

after(async () => {
  await prisma.workOpportunity.updateMany({ where: { id: { in: opportunityIds } }, data: { vendorPayoutId: null } });
  await prisma.vendorPayout.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.workOpportunityMessage.deleteMany({ where: { opportunityId: { in: opportunityIds } } });
  await prisma.workOpportunityTarget.deleteMany({ where: { opportunityId: { in: opportunityIds } } });
  await prisma.workOpportunity.deleteMany({ where: { id: { in: opportunityIds } } });
  await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.property.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { OR: [{ companyId: { in: companyIds } }, { id: { in: userIds } }] } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

async function completedOrder(title: string, payoutCents: number, clientPriceCents: number) {
  const created = await createAndSendOpportunity(owner, {
    title,
    description: "Payout test",
    trades: ["Plumbing"],
    propertyAddress: "100 Congress Ave",
    city: "Austin",
    state: "TX",
    zip: "78701",
    pricingMode: "FIXED_PAYOUT",
    payoutCents,
    clientPriceCents,
    acceptWindowMinutes: 60,
    targetMode: "SELECTED",
    companyIds: [companyId],
  });
  opportunityIds.push(created.id);
  const accepted = await acceptOpportunity(admin, created.id);
  await prisma.job.update({ where: { id: accepted.linkedJobId! }, data: { status: "COMPLETED" } });
  return created;
}

describe("weekly vendor payouts", () => {
  it("encrypts ACH details and never returns raw routing or account numbers", async () => {
    const saved = await savePayoutAccount(admin, {
      accountHolder: "Payout Co",
      bankName: "Frost Bank",
      accountType: "CHECKING",
      routingNumber: "111000025",
      accountNumber: "123456789",
    });
    const json = JSON.stringify(saved);
    assert.equal(json.includes("111000025"), false);
    assert.equal(json.includes("123456789"), false);
    assert.match(saved.masked ?? "", /Frost Bank/);
    assert.match(saved.masked ?? "", /••••0025/);
    assert.match(saved.masked ?? "", /••••6789/);
    const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
    assert.ok(company.payoutBankEncrypted);
    assert.equal(company.payoutBankEncrypted?.includes("111000025"), false);
    const decrypted = decryptPayoutBank(company.payoutBankEncrypted!);
    assert.equal(decrypted.routingNumber, "111000025");
    assert.equal(JSON.stringify(payoutAccountView(company)).includes("111000025"), false);
    await assert.rejects(() => savePayoutAccount(tech, { accountHolder: "Tech", bankName: "Bank", accountType: "CHECKING", routingNumber: "111000025", accountNumber: "9999" }));
  });

  it("rolls up unpaid completed work and blocks a second payout", async () => {
    const first = await completedOrder("Water heater", 18500, 42000);
    const second = await completedOrder("Drain line", 9500, 21000);
    const rollup = await getWeeklyPayoutRollup(owner, { period: "all", completedOnly: true });
    const vendor = rollup.vendors.find((row) => row.companyId === companyId);
    assert.ok(vendor);
    assert.equal(vendor?.amountCents, 28000);
    assert.equal(vendor?.workOrderCount, 2);
    assert.equal(JSON.stringify(rollup).includes("clientPriceCents"), false);
    assert.equal(JSON.stringify(rollup).includes("42000"), false);

    const paid = await recordManualPayout(owner, {
      companyId,
      workOrderIds: [first.id, second.id],
      provider: "MANUAL_ACH",
      reference: "ACH-1001",
      note: "Weekly batch",
    });
    assert.equal(paid.status, "PAID");
    assert.equal(paid.amountCents, 28000);
    const linked = await prisma.workOpportunity.findMany({ where: { id: { in: [first.id, second.id] } } });
    assert.equal(linked.every((row) => row.vendorPayoutId === paid.id && row.paidOutAt), true);
    await assert.rejects(() =>
      recordManualPayout(owner, { companyId, workOrderIds: [first.id], provider: "CHECK", reference: "100" }),
    );

    const masterHistory = await listVendorPayoutHistory(owner);
    const companyHistory = await listVendorPayoutHistory(admin);
    assert.equal(masterHistory.some((row) => row.id === paid.id), true);
    assert.equal(companyHistory.some((row) => row.id === paid.id && row.amountCents === 28000), true);
    assert.equal(JSON.stringify(companyHistory).includes("clientPriceCents"), false);
    assert.equal(JSON.stringify(companyHistory).includes("42000"), false);
    await assert.rejects(() => listVendorPayoutHistory(tech));

    const after = await getWeeklyPayoutRollup(owner, { period: "all" });
    assert.equal(after.vendors.some((row) => row.companyId === companyId), false);
  });

  it("lets only the owner master execute payouts and handles missing provider keys", async () => {
    const order = await completedOrder("Faucet", 7500, 16000);
    await assert.rejects(
      () => recordManualPayout(helper, { companyId, workOrderIds: [order.id], provider: "OTHER" }),
      (error: unknown) => error instanceof ForbiddenError,
    );
    const previousMercury = process.env.MERCURY_API_TOKEN;
    const previousAccount = process.env.MERCURY_ACCOUNT_ID;
    const previousStripe = process.env.STRIPE_SECRET_KEY;
    delete process.env.MERCURY_API_TOKEN;
    delete process.env.MERCURY_ACCOUNT_ID;
    delete process.env.STRIPE_SECRET_KEY;
    try {
      await assert.rejects(
        () => sendMercuryPayout(owner, { companyId, workOrderIds: [order.id] }),
        (error: unknown) => error instanceof Error && error.message.includes("Connect Mercury API keys"),
      );
      await assert.rejects(
        () => sendStripeGlobalPayout(owner, { companyId, workOrderIds: [order.id] }),
        (error: unknown) => error instanceof Error && error.message.includes("Connect Stripe keys"),
      );
    } finally {
      if (previousMercury) process.env.MERCURY_API_TOKEN = previousMercury;
      if (previousAccount) process.env.MERCURY_ACCOUNT_ID = previousAccount;
      if (previousStripe) process.env.STRIPE_SECRET_KEY = previousStripe;
    }
    const csv = await exportWeeklyPayoutCsv(owner, { period: "all" });
    assert.match(csv, /Company,Work Orders,Total Owed/);
    assert.equal(csv.includes("111000025"), false);
    assert.equal(csv.includes("16000"), false);
  });

  it("blocks technicians and non-owner masters over HTTP", async () => {
    const health = await fetch("http://127.0.0.1:43123/api/health").catch(() => null);
    if (!health?.ok) assert.fail("The app must be running on port 43123 to verify payout permissions.");
    const techCookie = `${SESSION_COOKIE}=${await signSession(tech.userId, "TECHNICIAN")}`;
    const helperCookie = `${SESSION_COOKIE}=${await signSession(helper.userId, "MASTER")}`;
    const adminCookie = `${SESSION_COOKIE}=${await signSession(adminId, "ADMIN")}`;
    const techSave = await fetch("http://127.0.0.1:43123/api/settings/payout-account", {
      method: "POST",
      headers: { cookie: techCookie, "content-type": "application/json" },
      body: JSON.stringify({ accountHolder: "Tech", bankName: "Bank", accountType: "CHECKING", routingNumber: "111000025", accountNumber: "123456789" }),
    });
    assert.equal(techSave.status, 403);
    const settings = await fetch("http://127.0.0.1:43123/settings", { headers: { cookie: adminCookie } });
    const settingsHtml = await settings.text();
    assert.equal(settingsHtml.includes("111000025"), false);
    assert.equal(settingsHtml.includes("123456789"), false);
    assert.match(settingsHtml, /Direct Deposit/);
    const helperPay = await fetch("http://127.0.0.1:43123/api/master/payouts", {
      method: "POST",
      headers: { cookie: helperCookie, "content-type": "application/json" },
      body: JSON.stringify({ action: "manual", companyId, workOrderIds: ["missing"], provider: "OTHER" }),
    });
    assert.equal(helperPay.status, 403);
    const opportunities = await fetch("http://127.0.0.1:43123/opportunities", { headers: { cookie: adminCookie } });
    const opportunitiesHtml = await opportunities.text();
    assert.match(opportunitiesHtml, /Payout History/);
    assert.equal(opportunitiesHtml.includes("clientPrice"), false);
    const techOpps = await fetch("http://127.0.0.1:43123/opportunities", { headers: { cookie: techCookie }, redirect: "manual" });
    assert.equal(techOpps.status, 403);
    await clearPayoutAccount(admin);
  });
});
