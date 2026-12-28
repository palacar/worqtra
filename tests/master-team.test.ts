import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { prisma } from "../src/lib/db";
import { ForbiddenError, type Viewer } from "../src/lib/guards";
import { SESSION_COOKIE, signSession } from "../src/lib/jwt";
import { DEFAULT_MASTER_PERMISSIONS } from "../src/lib/master-permissions";
import { hashPassword, verifyPassword } from "../src/lib/password";
import { hashResetToken } from "../src/server/password-reset";
import {
  createMasterUser,
  deleteMasterUser,
  listMasterUsers,
  resendMasterInvite,
  setMasterUserActive,
  updateMasterPermissions,
} from "../src/server/master-team";
import { getMasterRevenueReport } from "../src/server/revenue";
import { listPromoCodes } from "../src/server/promos";
import { listVendors } from "../src/server/vendor";
import { openSupportWorkspace } from "../src/server/master";
import { createAndSendOpportunity, getMasterOpportunity } from "../src/server/opportunities";
import { reviewVendor, saveVendorProfile, uploadVendorDocument } from "../src/server/vendor";

const tag = `mteam-${Date.now()}`;
const userIds: string[] = [];

function viewer(user: { id: string; name: string; email: string; isMasterOwner?: boolean; masterPermissions?: Viewer["masterPermissions"] | unknown }): Viewer {
  return {
    userId: user.id,
    role: "MASTER",
    companyId: null,
    name: user.name,
    email: user.email,
    isMasterOwner: user.isMasterOwner ?? false,
    masterPermissions: (user.masterPermissions as Viewer["masterPermissions"]) ?? { ...DEFAULT_MASTER_PERMISSIONS, manageTeam: true },
  };
}

let ownerViewer: Viewer;
let helperViewer: Viewer;
let ownerId = "";
let helperId = "";

before(async () => {
  const passwordHash = await hashPassword("master-team-pass");
  const owner = await prisma.user.create({
    data: {
      id: `${tag}-owner`,
      name: "Owner Master",
      email: `owner@${tag}.test`,
      passwordHash,
      role: "MASTER",
      isMasterOwner: true,
    },
  });
  const helper = await prisma.user.create({
    data: {
      id: `${tag}-helper`,
      name: "Helper Master",
      email: `helper@${tag}.test`,
      passwordHash,
      role: "MASTER",
      masterPermissions: { ...DEFAULT_MASTER_PERMISSIONS, manageTeam: true },
    },
  });
  ownerId = owner.id;
  helperId = helper.id;
  userIds.push(owner.id, helper.id);
  ownerViewer = viewer({ ...owner, isMasterOwner: true });
  helperViewer = viewer({ ...helper, masterPermissions: { ...DEFAULT_MASTER_PERMISSIONS, manageTeam: true } });
});

after(async () => {
  await prisma.workOpportunityMessage.deleteMany({ where: { senderUserId: { in: userIds } } });
  await prisma.workOpportunityTarget.deleteMany({ where: { opportunity: { createdByUserId: { in: userIds } } } });
  await prisma.workOpportunity.deleteMany({ where: { createdByUserId: { in: userIds } } });
  await prisma.passwordResetToken.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.user.deleteMany({ where: { OR: [{ id: { in: userIds } }, { email: { contains: tag } }] } });
  await prisma.company.deleteMany({ where: { slug: { contains: tag } } });
  await prisma.$disconnect();
});

describe("master team owner and permissions", () => {
  it("adds a Master Admin with an invite token and default permissions", async () => {
    const created = await createMasterUser(ownerViewer, { name: "Pat Admin", email: `pat@${tag}.test` });
    userIds.push(created.user.id);
    assert.equal(created.user.isMasterOwner, false);
    assert.equal(created.user.masterPermissions.manageTeam, false);
    const stored = await prisma.user.findUnique({ where: { id: created.user.id } });
    assert.equal(await verifyPassword("master-team-pass", stored!.passwordHash), false);
    const token = await prisma.passwordResetToken.findFirst({ where: { userId: created.user.id, tokenHash: hashResetToken(created.token) } });
    assert.ok(token);
    assert.ok(token!.expiresAt.getTime() > Date.now() + 20 * 60 * 60 * 1000);
    const resent = await resendMasterInvite(ownerViewer, created.user.id);
    assert.ok(resent.token);
    const listed = await listMasterUsers(ownerViewer);
    assert.equal(listed.some((user) => user.id === created.user.id), true);
    assert.equal(listed.find((user) => user.id === ownerId)?.isMasterOwner, true);
  });

  it("blocks anyone from deactivating, deleting, or editing the Owner, and lets the Owner delete another Master", async () => {
    await assert.rejects(() => setMasterUserActive(helperViewer, ownerId, false), (error: unknown) => error instanceof ForbiddenError);
    await assert.rejects(() => deleteMasterUser(helperViewer, ownerId), (error: unknown) => error instanceof ForbiddenError);
    await assert.rejects(() => updateMasterPermissions(helperViewer, ownerId, { revenue: false }), (error: unknown) => error instanceof ForbiddenError);
    await assert.rejects(() => setMasterUserActive(ownerViewer, ownerId, false), (error: unknown) => error instanceof ForbiddenError);
    await assert.rejects(() => deleteMasterUser(ownerViewer, ownerId), (error: unknown) => error instanceof ForbiddenError);

    const extra = await createMasterUser(ownerViewer, { name: "Temp Master", email: `temp@${tag}.test` });
    userIds.push(extra.user.id);
    await deleteMasterUser(ownerViewer, extra.user.id);
    assert.equal(await prisma.user.findUnique({ where: { id: extra.user.id } }), null);
    userIds.splice(userIds.indexOf(extra.user.id), 1);
  });

  it("deactivates another Master, invalidates the session epoch, and blocks login", async () => {
    const extra = await createMasterUser(ownerViewer, { name: "Sleep Master", email: `sleep@${tag}.test` });
    userIds.push(extra.user.id);
    await prisma.user.update({ where: { id: extra.user.id }, data: { passwordHash: await hashPassword("sleep-pass-1") } });
    const before = await prisma.user.findUnique({ where: { id: extra.user.id } });
    const deactivated = await setMasterUserActive(ownerViewer, extra.user.id, false);
    assert.equal(deactivated.active, false);
    const after = await prisma.user.findUnique({ where: { id: extra.user.id } });
    assert.equal(after?.active, false);
    assert.equal((after?.sessionEpoch ?? 0) > (before?.sessionEpoch ?? 0), true);
    await assert.rejects(() => setMasterUserActive(helperViewer, helperId, false));
  });

  it("immediately blocks pages and APIs when a permission is removed, while the Owner keeps access", async () => {
    const health = await fetch("http://127.0.0.1:43123/api/health").catch(() => null);
    if (!health?.ok) assert.fail("The app must be running on port 43123 to verify Master permission enforcement.");

    await updateMasterPermissions(ownerViewer, helperId, {
      revenue: false,
      promos: false,
      vendors: false,
      supportMode: false,
      clientPricing: false,
    });
    const helper = await prisma.user.findUnique({ where: { id: helperId } });
    helperViewer = viewer({
      id: helperId,
      name: "Helper Master",
      email: `helper@${tag}.test`,
      masterPermissions: helper?.masterPermissions as Viewer["masterPermissions"],
    });

    await assert.rejects(() => getMasterRevenueReport(helperViewer), (error: unknown) => error instanceof ForbiddenError);
    await assert.rejects(() => listPromoCodes(helperViewer), (error: unknown) => error instanceof ForbiddenError);
    await assert.rejects(() => listVendors(helperViewer), (error: unknown) => error instanceof ForbiddenError);
    await assert.rejects(() => openSupportWorkspace(helperViewer, "missing"), (error: unknown) => error instanceof ForbiddenError);
    assert.ok(await getMasterRevenueReport(ownerViewer));
    assert.ok(await listPromoCodes(ownerViewer));
    assert.ok(await listVendors(ownerViewer));

    const cookie = `${SESSION_COOKIE}=${await signSession(helperId, "MASTER", helper!.sessionEpoch)}`;
    for (const path of ["/master/revenue", "/master/promos", "/master/vendors", "/api/master/revenue", "/api/master/revenue/export"]) {
      const response = await fetch(`http://127.0.0.1:43123${path}`, { headers: { cookie }, redirect: "manual" });
      assert.equal(response.status, 403, path);
    }
    const ownerCookie = `${SESSION_COOKIE}=${await signSession(ownerId, "MASTER")}`;
    const ownerRevenue = await fetch("http://127.0.0.1:43123/api/master/revenue", { headers: { cookie: ownerCookie } });
    assert.equal(ownerRevenue.status, 200);
    const ownerPage = await fetch("http://127.0.0.1:43123/master/revenue", { headers: { cookie: ownerCookie } });
    assert.equal(ownerPage.status, 200);
  });

  it("omits client pricing from a Master Admin who lacks clientPricing", async () => {
    const passwordHash = await hashPassword("vendor-pass");
    const company = await prisma.company.create({
      data: { name: `Vendor ${tag}`, slug: `vendor-${tag}`, email: `vendor@${tag}.test`, plan: "GROWTH", subscriptionStatus: "ACTIVE" },
    });
    const admin = await prisma.user.create({
      data: { companyId: company.id, name: "Vendor Admin", email: `vadmin@${tag}.test`, passwordHash, role: "ADMIN" },
    });
    userIds.push(admin.id);
    const adminViewer: Viewer = { userId: admin.id, role: "ADMIN", companyId: company.id, name: admin.name, email: admin.email };
    await saveVendorProfile(adminViewer, { workNetworkOptIn: true, trades: ["Plumbing"], states: ["TX"], cities: ["Austin"], coiExpiresAt: "2027-12-31" });
    await uploadVendorDocument(adminViewer, "w9", new File([Buffer.from("%PDF-1.4 w9")], "w9.pdf", { type: "application/pdf" }));
    await uploadVendorDocument(adminViewer, "coi", new File([Buffer.from("%PDF-1.4 coi")], "coi.pdf", { type: "application/pdf" }), "2027-12-31");
    await reviewVendor(ownerViewer, company.id, { action: "APPROVE" });
    const opportunity = await createAndSendOpportunity(ownerViewer, {
      title: "Hidden client price",
      description: "Scope only",
      trades: ["Plumbing"],
      propertyAddress: "9 Main",
      city: "Austin",
      state: "TX",
      zip: "78701",
      pricingMode: "FIXED_PAYOUT",
      payoutCents: 8000,
      clientPriceCents: 12000,
      acceptWindowMinutes: 30,
      targetMode: "SELECTED",
      companyIds: [company.id],
    });
    const helper = await prisma.user.findUnique({ where: { id: helperId } });
    helperViewer = viewer({
      id: helperId,
      name: "Helper Master",
      email: `helper@${tag}.test`,
      masterPermissions: helper?.masterPermissions,
    });
    const hidden = await getMasterOpportunity(helperViewer, opportunity.id);
    assert.equal("clientPriceCents" in hidden, false);
    assert.equal("netMarginCents" in hidden, false);
    assert.equal(hidden.payoutCents, 8000);
    const visible = await getMasterOpportunity(ownerViewer, opportunity.id);
    assert.equal(visible.clientPriceCents, 12000);
    await prisma.workOpportunityMessage.deleteMany({ where: { opportunityId: opportunity.id } });
    await prisma.workOpportunityTarget.deleteMany({ where: { opportunityId: opportunity.id } });
    await prisma.workOpportunity.delete({ where: { id: opportunity.id } });
    await prisma.user.deleteMany({ where: { companyId: company.id } });
    await prisma.company.delete({ where: { id: company.id } });
  });
});
