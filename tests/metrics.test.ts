import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import { ForbiddenError, type Viewer } from "../src/lib/guards";
import { DEFAULT_MASTER_PERMISSIONS } from "../src/lib/master-permissions";
import { exportMasterMetricsCsv, getMasterMetrics } from "../src/server/metrics";
import { recordPlanChange, recordSubscriptionEvent } from "../src/server/subscription-events";

const tag = `metrics-${Date.now()}`;
const companyIds: string[] = [];
const userIds: string[] = [];

function master(partial: Partial<Viewer> & { userId: string; email: string }): Viewer {
  return {
    userId: partial.userId,
    role: "MASTER",
    companyId: null,
    name: "Master",
    email: partial.email,
    isMasterOwner: partial.isMasterOwner ?? false,
    masterPermissions: partial.masterPermissions ?? { ...DEFAULT_MASTER_PERMISSIONS, metrics: true },
  };
}

let owner: Viewer;
let blocked: Viewer;
let paidId = "";

before(async () => {
  const passwordHash = await hash("MetricsTest!234", 4);
  const ownerUser = await prisma.user.create({
    data: { email: `owner-${tag}@test.local`, name: "Owner", role: "MASTER", passwordHash, isMasterOwner: true },
  });
  const blockedUser = await prisma.user.create({
    data: { email: `blocked-${tag}@test.local`, name: "Blocked", role: "MASTER", passwordHash, masterPermissions: { ...DEFAULT_MASTER_PERMISSIONS, metrics: false } },
  });
  userIds.push(ownerUser.id, blockedUser.id);
  owner = master({ userId: ownerUser.id, email: ownerUser.email, isMasterOwner: true });
  blocked = master({ userId: blockedUser.id, email: blockedUser.email, masterPermissions: { ...DEFAULT_MASTER_PERMISSIONS, metrics: false } });

  const paid = await prisma.company.create({
    data: { name: `Paid ${tag}`, slug: `paid-${tag}`, email: `paid-${tag}@test.local`, plan: "GROWTH", subscriptionStatus: "ACTIVE" },
  });
  const comped = await prisma.company.create({
    data: { name: `Comped ${tag}`, slug: `comped-${tag}`, email: `comped-${tag}@test.local`, plan: "BUSINESS", subscriptionStatus: "ACTIVE", comped: true },
  });
  const trial = await prisma.company.create({
    data: { name: `Trial ${tag}`, slug: `trial-${tag}`, email: `trial-${tag}@test.local`, plan: "STARTER", subscriptionStatus: "TRIALING" },
  });
  companyIds.push(paid.id, comped.id, trial.id);
  paidId = paid.id;
  await recordSubscriptionEvent({ companyId: paid.id, type: "CREATED", newPlan: "STARTER", amountCents: 4999, at: paid.createdAt });
  await recordPlanChange(paid.id, "STARTER", "GROWTH");
  await recordSubscriptionEvent({ companyId: comped.id, type: "COMPED", newPlan: "BUSINESS", amountCents: 0, at: comped.createdAt });
  await recordSubscriptionEvent({ companyId: trial.id, type: "CREATED", newPlan: "STARTER", amountCents: 0, at: trial.createdAt });
});

after(async () => {
  await prisma.subscriptionEvent.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

describe("master metrics", () => {
  it("counts paid MRR after promos and keeps comped companies out of MRR", async () => {
    const report = await getMasterMetrics(owner, { from: "2020-01-01", to: "2099-01-01" });
    const paid = report.companies.find((company) => company.name === `Paid ${tag}`);
    const comped = report.companies.find((company) => company.name === `Comped ${tag}`);
    assert.equal(paid?.monthlyCents, 8999);
    assert.equal(comped?.monthlyCents, 0);
    assert.ok(report.mrrCents >= 8999);
    assert.ok(report.compedCompanies >= 1);
    assert.equal(report.arrCents, report.mrrCents * 12);
    const events = await prisma.subscriptionEvent.findMany({ where: { companyId: paidId }, orderBy: { at: "asc" } });
    assert.equal(events.some((event) => event.type === "UPGRADED" && event.newPlan === "GROWTH"), true);
    const csv = await exportMasterMetricsCsv(owner, { from: "2020-01-01", to: "2099-01-01" });
    assert.match(csv, /MRR/);
    assert.match(csv, new RegExp(`Paid ${tag}`));
  });

  it("blocks a master admin without the Metrics permission", async () => {
    await assert.rejects(() => getMasterMetrics(blocked, { from: "2020-01-01", to: "2099-01-01" }), ForbiddenError);
  });
});
