import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { SESSION_COOKIE, signSession } from "../src/lib/jwt";
import { hashPassword } from "../src/lib/password";
import { monthlyCents } from "../src/lib/plans";
import { exportMasterRevenueCsv, getMasterRevenueReport } from "../src/server/revenue";

const tag = `rev-${Date.now()}`;
const companyIds: string[] = [];
let master: Viewer;
let masterId = "";
let vendorId = "";

before(async () => {
  const passwordHash = await hashPassword("rev-pass");
  const user = await prisma.user.create({
    data: { id: `${tag}-master`, name: "Master", email: `master@${tag}.test`, passwordHash, role: "MASTER", isMasterOwner: true },
  });
  masterId = user.id;
  master = { userId: user.id, role: "MASTER", companyId: null, name: user.name, email: user.email, isMasterOwner: true };
  const starter = await prisma.company.create({
    data: { name: `Starter ${tag}`, slug: `starter-${tag}`, email: `s@${tag}.test`, plan: "STARTER", subscriptionStatus: "ACTIVE" },
  });
  const growth = await prisma.company.create({
    data: {
      name: `Growth ${tag}`,
      slug: `growth-${tag}`,
      email: `g@${tag}.test`,
      plan: "GROWTH",
      subscriptionStatus: "ACTIVE",
      promoPercentOff: 10,
      promoDurationType: "FOREVER",
    },
  });
  const business = await prisma.company.create({
    data: { name: `Business ${tag}`, slug: `business-${tag}`, email: `b@${tag}.test`, plan: "BUSINESS", subscriptionStatus: "ACTIVE", comped: true },
  });
  const pastDue = await prisma.company.create({
    data: { name: `Past ${tag}`, slug: `past-${tag}`, email: `p@${tag}.test`, plan: "STARTER", subscriptionStatus: "PAST_DUE" },
  });
  companyIds.push(starter.id, growth.id, business.id, pastDue.id);
  vendorId = growth.id;
  await prisma.workOpportunity.create({
    data: {
      workOrderNumber: `WO-${tag}`,
      title: "Revenue job",
      description: "Scope only",
      propertyAddress: "1 Main",
      city: "Austin",
      state: "TX",
      zip: "78701",
      pricingMode: "FIXED_PAYOUT",
      payoutCents: 10000,
      clientPriceCents: 15000,
      acceptWindowMinutes: 30,
      expiresAt: new Date(Date.now() + 30 * 60_000),
      status: "ACCEPTED",
      acceptedCompanyId: vendorId,
      acceptedAt: new Date(),
      createdByUserId: masterId,
    },
  });
});

after(async () => {
  await prisma.workOpportunity.deleteMany({ where: { createdByUserId: masterId } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { id: masterId } });
  await prisma.$disconnect();
});

describe("master revenue and accounting", () => {
  it("calculates SaaS MRR/ARR with tiers, promos, and comped companies", async () => {
    const report = await getMasterRevenueReport(master, { period: "all" });
    const starter = report.saas.tiers.find((tier) => tier.plan === "STARTER");
    const growth = report.saas.tiers.find((tier) => tier.plan === "GROWTH");
    const business = report.saas.tiers.find((tier) => tier.plan === "BUSINESS");
    assert.ok((starter?.companyCount ?? 0) >= 1);
    assert.equal(monthlyCents("STARTER"), 4999);
    assert.equal(monthlyCents("GROWTH"), 8999);
    assert.equal(monthlyCents("BUSINESS"), 12499);
    assert.ok((growth?.promoDiscountCents ?? 0) >= 900);
    assert.equal(report.saas.companies.find((company) => company.name === `Business ${tag}`)?.monthlyCents, 0);
    assert.ok(report.saas.compedCompanies >= 1);
    assert.ok(report.saas.suspendedOrPastDue >= 1);
    assert.equal(report.saas.arrCents, report.saas.mrrCents * 12);
    assert.ok(report.saas.mrrCents >= 4999 + Math.round(8999 * 0.9));
  });

  it("reports work order client revenue, vendor payouts, margin, and per-vendor earnings", async () => {
    const report = await getMasterRevenueReport(master, { period: "today", companyId: vendorId });
    assert.ok(report.work.count >= 1);
    assert.ok(report.work.clientRevenueCents >= 15000);
    assert.ok(report.work.vendorPayoutCents >= 10000);
    assert.equal(report.work.marginCents, report.work.clientRevenueCents - report.work.vendorPayoutCents);
    const vendor = report.vendors.find((row) => row.companyId === vendorId);
    assert.ok(vendor);
    assert.ok((vendor?.today.vendorCents ?? 0) >= 10000);
    assert.ok((vendor?.week.clientCents ?? 0) >= 15000);
    assert.ok((vendor?.month.marginCents ?? 0) >= 5000);
    assert.ok((vendor?.period.count ?? 0) >= 1);
  });

  it("exports the filtered accounting CSV", async () => {
    const csv = await exportMasterRevenueCsv(master, { period: "all", companyId: vendorId });
    assert.match(csv, /Active MRR/);
    assert.match(csv, /Vendor period/);
    assert.match(csv, /Revenue job/);
    const health = await fetch("http://127.0.0.1:43123/api/health").catch(() => null);
    if (!health?.ok) assert.fail("The app must be running on port 43123 to verify CSV export.");
    const cookie = `${SESSION_COOKIE}=${await signSession(masterId, "MASTER")}`;
    const response = await fetch("http://127.0.0.1:43123/api/master/revenue/export?period=all", { headers: { cookie } });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /text\/csv/);
    assert.match(await response.text(), /Work order/);
  });
});
