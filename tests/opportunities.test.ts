import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import { AuthError, type Viewer } from "../src/lib/guards";
import { SESSION_COOKIE, signSession } from "../src/lib/jwt";
import { createVisit } from "../src/server/schedule";
import {
  acceptOpportunity,
  cancelOpportunity,
  createAndSendOpportunity,
  getCompanyOpportunity,
  getMasterOpportunity,
  listCompanyOpportunities,
  postOpportunityMessage,
  reassignOpportunity,
} from "../src/server/opportunities";
import { eligibleVendors, listVendors, reviewVendor, saveVendorProfile, uploadVendorDocument } from "../src/server/vendor";

const tag = `wo-${Date.now()}`;
const companyIds: string[] = [];
const opportunityIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string | null, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

let master: Viewer;
let alphaAdmin: Viewer;
let alphaManager: Viewer;
let alphaTech: Viewer;
let betaAdmin: Viewer;
let gammaAdmin: Viewer;
let alphaId = "";
let betaId = "";
let gammaId = "";

async function makeCompany(name: string, plan: "STARTER" | "GROWTH" | "BUSINESS", adminEmail: string) {
  const passwordHash = await hash("wo-test", 4);
  const company = await prisma.company.create({
    data: { name, slug: `${name.toLowerCase().replace(/\s+/g, "-")}-${tag}`, email: `${name}@${tag}.test`, plan, subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(company.id);
  const admin = await prisma.user.create({
    data: { companyId: company.id, name: `${name} Admin`, email: adminEmail, passwordHash, role: "ADMIN" },
  });
  return { company, admin };
}

before(async () => {
  const passwordHash = await hash("wo-test", 4);
  await prisma.user.create({
    data: { id: `${tag}-master`, name: "Master", email: `master@${tag}.test`, passwordHash, role: "MASTER" },
  });
  master = viewer(`${tag}-master`, "MASTER", null, "Master");
  const alpha = await makeCompany(`Alpha ${tag}`, "GROWTH", `alpha@${tag}.test`);
  const beta = await makeCompany(`Beta ${tag}`, "STARTER", `beta@${tag}.test`);
  const gamma = await makeCompany(`Gamma ${tag}`, "BUSINESS", `gamma@${tag}.test`);
  alphaId = alpha.company.id;
  betaId = beta.company.id;
  gammaId = gamma.company.id;
  await prisma.user.createMany({
    data: [
      { id: `${tag}-alpha-manager`, companyId: alphaId, name: "Mo", email: `mo@${tag}.test`, passwordHash, role: "MANAGER" },
      { id: `${tag}-alpha-tech`, companyId: alphaId, name: "Ty", email: `ty@${tag}.test`, passwordHash, role: "TECHNICIAN" },
    ],
  });
  alphaAdmin = viewer(alpha.admin.id, "ADMIN", alphaId, "Alpha");
  alphaManager = viewer(`${tag}-alpha-manager`, "MANAGER", alphaId, "Mo");
  alphaTech = viewer(`${tag}-alpha-tech`, "TECHNICIAN", alphaId, "Ty");
  betaAdmin = viewer(beta.admin.id, "ADMIN", betaId, "Beta");
  gammaAdmin = viewer(gamma.admin.id, "ADMIN", gammaId, "Gamma");
});

after(async () => {
  await prisma.workOpportunityMessage.deleteMany({ where: { opportunityId: { in: opportunityIds } } });
  await prisma.workOpportunityTarget.deleteMany({ where: { opportunityId: { in: opportunityIds } } });
  await prisma.workOpportunity.deleteMany({ where: { id: { in: opportunityIds } } });
  await prisma.visit.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.property.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { OR: [{ companyId: { in: companyIds } }, { id: `${tag}-master` }] } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

async function enroll(admin: Viewer, trades: string[], states: string[], cities: string[]) {
  await saveVendorProfile(admin, { workNetworkOptIn: true, trades, states, cities, coiExpiresAt: "2027-12-31" });
  const w9 = new File([Buffer.from("%PDF-1.4 w9")], "w9.pdf", { type: "application/pdf" });
  const coi = new File([Buffer.from("%PDF-1.4 coi")], "coi.pdf", { type: "application/pdf" });
  await uploadVendorDocument(admin, "w9", w9);
  await uploadVendorDocument(admin, "coi", coi, "2027-12-31");
}

describe("work opportunities and vendor network", () => {
  it("lets a company opt in with multiple trades and documents, then lets Master approve and filter", async () => {
    await enroll(alphaAdmin, ["Plumbing", "Custom Tile"], ["TX", "CO"], ["Austin", "Denver"]);
    await enroll(betaAdmin, ["Electrical"], ["WA"], ["Seattle"]);
    await enroll(gammaAdmin, ["HVAC"], ["TX"], ["Austin"]);
    const pending = await prisma.company.findUnique({ where: { id: alphaId } });
    assert.equal(pending?.vendorStatus, "PENDING_REVIEW");
    assert.deepEqual(pending?.vendorTrades.sort(), ["Custom Tile", "Plumbing"]);

    await reviewVendor(master, alphaId, { action: "APPROVE", trades: ["Plumbing", "Remodeling"], states: ["TX"], cities: ["Austin"] });
    await reviewVendor(master, betaId, { action: "APPROVE" });
    await reviewVendor(master, gammaId, { action: "APPROVE" });

    const texas = await listVendors(master, { state: "TX", city: "austin", trade: "Plumbing", plan: "GROWTH", status: "APPROVED" });
    assert.equal(texas.some((vendor) => vendor.id === alphaId), true);
    assert.equal(texas.some((vendor) => vendor.id === betaId), false);
    const edited = await prisma.company.findUnique({ where: { id: alphaId } });
    assert.equal(edited?.vendorTrades.includes("Remodeling"), true);

    await assert.rejects(() => saveVendorProfile(alphaTech, { workNetworkOptIn: true, trades: [], states: [], cities: [] }), (error: unknown) => error instanceof AuthError);
  });

  it("sends a timed work order, awards the first accept, and blocks the second company", async () => {
    const opportunity = await createAndSendOpportunity(master, {
      title: "Replace hose bib",
      description: "Front yard hose bib is leaking.",
      trades: ["Plumbing"],
      propertyAddress: "100 Congress Ave",
      city: "Austin",
      state: "TX",
      zip: "78701",
      pricingMode: "FIXED_PAYOUT",
      payoutCents: 18500,
      clientPriceCents: 26000,
      acceptWindowMinutes: 30,
      targetMode: "ALL",
      filterState: "TX",
    });
    opportunityIds.push(opportunity.id);
    const targets = await prisma.workOpportunityTarget.findMany({ where: { opportunityId: opportunity.id } });
    assert.equal(targets.some((target) => target.companyId === alphaId), true);
    assert.equal(targets.some((target) => target.companyId === gammaId), false);

    const [first, second] = await Promise.allSettled([acceptOpportunity(alphaAdmin, opportunity.id), acceptOpportunity(gammaAdmin, opportunity.id)]);
    const winner = first.status === "fulfilled" ? first : second;
    const loser = first.status === "rejected" ? first : second;
    assert.equal(winner.status, "fulfilled");
    assert.equal(loser.status, "rejected");
    if (loser.status === "rejected") assert.match(String(loser.reason), /no longer available/);
    const accepted = await prisma.workOpportunity.findUnique({ where: { id: opportunity.id } });
    assert.equal(accepted?.status, "ACCEPTED");
    assert.ok(accepted?.linkedJobId);
    const job = await prisma.job.findUnique({ where: { id: accepted!.linkedJobId! }, include: { client: true } });
    assert.equal(job?.client.name, "Worqtra Network");
    assert.equal(job?.description.includes("185"), false);
    assert.equal(job?.description.includes("260"), false);
    const masterView = await getMasterOpportunity(master, opportunity.id);
    assert.equal(masterView.clientPriceCents, 26000);
    assert.equal(masterView.payoutCents, 18500);
    assert.equal(masterView.netMarginCents, 7500);
    const companyView = await getCompanyOpportunity(alphaAdmin, opportunity.id);
    assert.equal("clientPriceCents" in companyView, false);
    assert.equal(companyView.payoutCents, 18500);
    assert.match(companyView.description, /hose bib/);
    const listed = await listCompanyOpportunities(alphaAdmin);
    assert.equal(listed.accepted.some((item) => "clientPriceCents" in item), false);
    assert.ok(listed.earnings.today.totalCents >= 18500);
    assert.ok(listed.earnings.week.totalCents >= 18500);
    assert.ok(listed.earnings.month.totalCents >= 18500);

    const gammaOpen = await listCompanyOpportunities(gammaAdmin);
    assert.equal(gammaOpen.open.some((item) => item.id === opportunity.id), false);
    await assert.rejects(() => listCompanyOpportunities(alphaTech), (error: unknown) => error instanceof AuthError);
  });

  it("shows live scheduling on the Master detail view after the company schedules the linked job", async () => {
    const opportunity = await prisma.workOpportunity.findFirst({ where: { id: { in: opportunityIds }, status: "ACCEPTED" } });
    assert.ok(opportunity?.linkedJobId);
    const before = await getMasterOpportunity(master, opportunity!.id);
    assert.equal(before.liveStatus.label, "Not scheduled yet");
    await createVisit(alphaAdmin, { jobId: opportunity!.linkedJobId!, date: "2026-12-29", start: "09:00", end: "11:00" });
    const afterSchedule = await getMasterOpportunity(master, opportunity!.id);
    assert.equal(afterSchedule.liveStatus.label, "Scheduled");
    assert.match(afterSchedule.liveStatus.detail, /2026|9:00|09/);
  });

  it("lets Master cancel, reassign directly, rebroadcast, and message the accepted company", async () => {
    const open = await createAndSendOpportunity(master, {
      title: "Paint hallway",
      description: "Two coats.",
      trades: ["Plumbing"],
      propertyAddress: "200 Congress Ave",
      city: "Austin",
      state: "TX",
      zip: "78701",
      pricingMode: "REQUEST_QUOTE",
      acceptWindowMinutes: 45,
      targetMode: "ALL",
      filterState: "TX",
    });
    opportunityIds.push(open.id);
    await acceptOpportunity(alphaAdmin, open.id);
    await postOpportunityMessage(master, open.id, "Please confirm arrival window.");
    await postOpportunityMessage(alphaManager, open.id, "We can be there tomorrow morning.");
    const thread = await getMasterOpportunity(master, open.id);
    assert.equal(thread.messages.length, 2);

    await cancelOpportunity(master, open.id, "Client postponed");
    const canceled = await prisma.workOpportunity.findUnique({ where: { id: open.id } });
    assert.equal(canceled?.status, "CANCELED");
    const job = await prisma.job.findUnique({ where: { id: canceled!.linkedJobId! } });
    assert.equal(job?.status, "CANCELED");
    assert.match(job?.internalNote ?? "", /Canceled by Worqtra/);

    const again = await createAndSendOpportunity(master, {
      title: "Reset disposal",
      description: "Kitchen disposal jam.",
      trades: ["Plumbing"],
      propertyAddress: "300 Congress Ave",
      city: "Austin",
      state: "TX",
      zip: "78701",
      pricingMode: "FIXED_PAYOUT",
      payoutCents: 9900,
      acceptWindowMinutes: 20,
      targetMode: "SELECTED",
      companyIds: [alphaId],
      filterState: "TX",
    });
    opportunityIds.push(again.id);
    await acceptOpportunity(alphaAdmin, again.id);
    await reassignOpportunity(master, again.id, { mode: "DIRECT", companyId: betaId }).catch(async () => {
      await reviewVendor(master, betaId, { action: "APPROVE", trades: ["Plumbing", "Electrical"], states: ["TX", "WA"], cities: ["Austin", "Seattle"] });
      await reassignOpportunity(master, again.id, { mode: "DIRECT", companyId: betaId });
    });
    const reassigned = await prisma.workOpportunity.findUnique({ where: { id: again.id } });
    assert.equal(reassigned?.acceptedCompanyId, betaId);
    assert.equal(reassigned?.status, "ACCEPTED");

    await reassignOpportunity(master, again.id, { mode: "BROADCAST", acceptWindowMinutes: 15, filterState: "TX", trades: ["Plumbing"] });
    const broadcast = await prisma.workOpportunity.findUnique({ where: { id: again.id } });
    assert.equal(broadcast?.status, "OPEN");
    assert.equal(broadcast?.acceptedCompanyId, null);
    assert.ok((broadcast?.expiresAt.getTime() ?? 0) > Date.now());
  });

  it("lets Master send a selected work order to any company and still limits all-vendor sends", async () => {
    const outsider = await makeCompany(`Outsider ${tag}`, "STARTER", `outsider@${tag}.test`);
    const selected = await createAndSendOpportunity(master, {
      title: "Selected outsider",
      description: "Send outside the usual filters.",
      trades: ["Plumbing"],
      propertyAddress: "500 Congress Ave",
      city: "Austin",
      state: "TX",
      zip: "78701",
      pricingMode: "FIXED_PAYOUT",
      payoutCents: 7200,
      acceptWindowMinutes: 30,
      targetMode: "SELECTED",
      companyIds: [outsider.company.id],
      filterState: "TX",
      filterCity: "Austin",
    });
    opportunityIds.push(selected.id);
    const targets = await prisma.workOpportunityTarget.findMany({ where: { opportunityId: selected.id } });
    assert.deepEqual(targets.map((target) => target.companyId), [outsider.company.id]);
    const outsiderAdmin = viewer(outsider.admin.id, "ADMIN", outsider.company.id, "Outsider");
    const accepted = await acceptOpportunity(outsiderAdmin, selected.id);
    assert.ok(accepted.linkedJobId);
    const job = await prisma.job.findUnique({ where: { id: accepted.linkedJobId! }, include: { workOpportunity: true } });
    assert.equal(job?.workOpportunity?.id, selected.id);

    const broadcast = await createAndSendOpportunity(master, {
      title: "Approved only",
      description: "All matching approved vendors.",
      trades: ["Plumbing"],
      propertyAddress: "600 Congress Ave",
      city: "Austin",
      state: "TX",
      zip: "78701",
      pricingMode: "FIXED_PAYOUT",
      payoutCents: 6400,
      acceptWindowMinutes: 30,
      targetMode: "ALL",
      filterState: "TX",
      filterCity: "Austin",
    });
    opportunityIds.push(broadcast.id);
    const broadcastTargets = await prisma.workOpportunityTarget.findMany({ where: { opportunityId: broadcast.id } });
    assert.equal(broadcastTargets.some((target) => target.companyId === outsider.company.id), false);
    assert.equal(broadcastTargets.some((target) => target.companyId === alphaId), true);
    assert.equal(broadcastTargets.some((target) => target.companyId === betaId), false);

    const health = await fetch("http://127.0.0.1:43123/api/health").catch(() => null);
    if (!health?.ok) assert.fail("The app must be running on port 43123 to verify the vendor dropdown.");
    const masterCookie = `${SESSION_COOKIE}=${await signSession(master.userId, "MASTER")}`;
    const page = await fetch("http://127.0.0.1:43123/master/opportunities/new", { headers: { cookie: masterCookie } });
    const html = await page.text();
    assert.match(html, /Select specific vendors/);
    const picker = await import("node:fs").then((fs) => fs.readFileSync("src/components/vendor-picker.tsx", "utf8"));
    assert.match(picker, /All states/);
    assert.match(picker, /Search company, city, state, or trade/);
  });

  it("blocks technicians and non-targeted companies over HTTP", async () => {
    const health = await fetch("http://127.0.0.1:43123/api/health").catch(() => null);
    if (!health?.ok) assert.fail("The app must be running on port 43123 to verify opportunity permissions.");
    const opportunity = await createAndSendOpportunity(master, {
      title: "Targeted only",
      description: "Alpha only.",
      trades: ["Plumbing"],
      propertyAddress: "400 Congress Ave",
      city: "Austin",
      state: "TX",
      zip: "78701",
      pricingMode: "FIXED_PAYOUT",
      payoutCents: 5000,
      acceptWindowMinutes: 30,
      targetMode: "SELECTED",
      companyIds: [alphaId],
      filterState: "TX",
    });
    opportunityIds.push(opportunity.id);

    const techCookie = `${SESSION_COOKIE}=${await signSession(alphaTech.userId, "TECHNICIAN")}`;
    const techPage = await fetch("http://127.0.0.1:43123/opportunities", { headers: { cookie: techCookie }, redirect: "manual" });
    assert.equal(techPage.status, 403);
    const techAccept = await fetch(`http://127.0.0.1:43123/api/opportunities/${opportunity.id}/accept`, { method: "POST", headers: { cookie: techCookie } });
    assert.equal(techAccept.status, 403);
    const techApi = await fetch("http://127.0.0.1:43123/api/opportunities", { headers: { cookie: techCookie } });
    assert.equal(techApi.status, 403);

    const betaCookie = `${SESSION_COOKIE}=${await signSession(betaAdmin.userId, "ADMIN")}`;
    const betaAccept = await fetch(`http://127.0.0.1:43123/api/opportunities/${opportunity.id}/accept`, { method: "POST", headers: { cookie: betaCookie } });
    assert.equal(betaAccept.status, 409);
    assert.match(await betaAccept.text(), /no longer available/);
    const betaFile = await fetch(`http://127.0.0.1:43123/api/vendor/files/${alphaId}/w9`, { headers: { cookie: betaCookie } });
    assert.equal(betaFile.status, 404);

    const alphaCookie = `${SESSION_COOKIE}=${await signSession(alphaAdmin.userId, "ADMIN")}`;
    const settings = await fetch("http://127.0.0.1:43123/settings", { headers: { cookie: alphaCookie } });
    assert.match(await settings.text(), /Work Opportunities Network/);
    const companyApi = await fetch("http://127.0.0.1:43123/api/opportunities", { headers: { cookie: alphaCookie } });
    assert.equal(companyApi.status, 200);
    const companyPayload = await companyApi.text();
    assert.equal(companyPayload.includes("clientPriceCents"), false);
    const companyPage = await fetch("http://127.0.0.1:43123/opportunities", { headers: { cookie: alphaCookie } });
    const companyHtml = await companyPage.text();
    assert.match(companyHtml, /Vendor Contract Price|vendor earnings/i);
    assert.equal(companyHtml.includes("Client / Proposal Price"), false);
    assert.equal(companyHtml.includes("clientPriceCents"), false);
    const masterCookie = `${SESSION_COOKIE}=${await signSession(master.userId, "MASTER")}`;
    const vendors = await fetch("http://127.0.0.1:43123/master/vendors", { headers: { cookie: masterCookie } });
    assert.equal(vendors.status, 200);
    assert.match(await vendors.text(), /Vendors/);
  });
});
