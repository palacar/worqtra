import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { SESSION_COOKIE, signSession } from "../src/lib/jwt";
import { todayKey } from "../src/lib/dates";
import { saveClient } from "../src/server/clients";
import { createJob } from "../src/server/jobs";
import { saveInvoice } from "../src/server/invoices";
import { createVisit } from "../src/server/schedule";

const tag = `badge-${Date.now()}`;
let companyId = "";
let admin: Viewer;
let tech: Viewer;
let regularJobId = "";
let networkJobId = "";
let opportunityId = "";
let invoiceToken = "";
let portalToken = "";
let invoiceId = "";

before(async () => {
  const passwordHash = await hash("badge-pass", 4);
  const company = await prisma.company.create({
    data: { name: `Badge Co ${tag}`, slug: `badge-${tag}`, email: `office@${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  companyId = company.id;
  const adminUser = await prisma.user.create({
    data: { companyId, name: "Ada", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
  });
  const techUser = await prisma.user.create({
    data: { companyId, name: "Ty", email: `ty@${tag}.test`, passwordHash, role: "TECHNICIAN" },
  });
  const master = await prisma.user.create({
    data: { name: "Master", email: `master@${tag}.test`, passwordHash, role: "MASTER" },
  });
  admin = { userId: adminUser.id, role: "ADMIN", companyId, name: "Ada", email: adminUser.email };
  tech = { userId: techUser.id, role: "TECHNICIAN", companyId, name: "Ty", email: techUser.email };
  const client = await saveClient(admin, { name: "Pat Client", email: `pat@${tag}.test`, phone: "5125550100" });
  assert.ok(client);
  portalToken = client.portalToken;
  const regular = await createJob(admin, { clientId: client.id, title: "Regular kitchen job" });
  regularJobId = regular.id;
  const network = await createJob(admin, { clientId: client.id, title: "Network hose bib" });
  networkJobId = network.id;
  await prisma.job.update({
    where: { id: networkJobId },
    data: { assignedTechnicianId: techUser.id, status: "SCHEDULED" },
  });
  const opportunity = await prisma.workOpportunity.create({
    data: {
      workOrderNumber: `WO-${tag}`,
      title: "Network hose bib",
      propertyAddress: "100 Congress Ave",
      city: "Austin",
      state: "TX",
      zip: "78701",
      pricingMode: "FIXED_PAYOUT",
      payoutCents: 18500,
      acceptWindowMinutes: 30,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      status: "ACCEPTED",
      acceptedCompanyId: companyId,
      acceptedAt: new Date(),
      linkedJobId: networkJobId,
      createdByUserId: master.id,
    },
  });
  opportunityId = opportunity.id;
  await createVisit(admin, { jobId: networkJobId, date: todayKey(), start: "09:00", end: "11:00", technicianId: techUser.id });
  const invoice = await saveInvoice(admin, {
    clientId: client.id,
    jobId: networkJobId,
    title: "Network hose bib",
    issueDate: todayKey(),
    dueDate: todayKey(),
    taxPercent: 0,
    discountType: "NONE",
    lines: [{ description: "Hose bib", quantity: 1, unitPriceCents: 18500, taxable: false }],
  });
  assert.ok(invoice);
  invoiceId = invoice.id;
  invoiceToken = invoice.publicToken;
  await prisma.invoice.update({ where: { id: invoice.id }, data: { status: "SENT", sentAt: new Date() } });
});

after(async () => {
  await prisma.workOpportunity.deleteMany({ where: { id: opportunityId } });
  await prisma.visit.deleteMany({ where: { companyId } });
  await prisma.payment.deleteMany({ where: { companyId } });
  await prisma.invoiceLine.deleteMany({ where: { invoice: { companyId } } });
  await prisma.invoice.deleteMany({ where: { companyId } });
  await prisma.job.deleteMany({ where: { companyId } });
  await prisma.client.deleteMany({ where: { companyId } });
  await prisma.user.deleteMany({ where: { OR: [{ companyId }, { email: { contains: tag } }] } });
  await prisma.company.deleteMany({ where: { id: companyId } });
  await prisma.$disconnect();
});

describe("Worqtra Job badge", () => {
  it("shows the badge on linked network jobs and keeps it off regular jobs and client surfaces", async () => {
    const health = await fetch("http://127.0.0.1:43123/api/health").catch(() => null);
    if (!health?.ok) assert.fail("The app must be running on port 43123 to verify the Worqtra Job badge.");

    const adminCookie = `${SESSION_COOKIE}=${await signSession(admin.userId, "ADMIN")}`;
    const techCookie = `${SESSION_COOKIE}=${await signSession(tech.userId, "TECHNICIAN")}`;

    const jobs = await fetch("http://127.0.0.1:43123/jobs", { headers: { cookie: adminCookie } });
    const jobsHtml = await jobs.text();
    assert.match(jobsHtml, /Worqtra Job/);
    assert.match(jobsHtml, /Network hose bib/);
    assert.match(jobsHtml, /Regular kitchen job/);
    const regularBlock = jobsHtml.split("Regular kitchen job")[1]?.slice(0, 400) ?? "";
    assert.equal(regularBlock.includes("Worqtra Job"), false);

    const networkDetail = await fetch(`http://127.0.0.1:43123/jobs/${networkJobId}`, { headers: { cookie: adminCookie } });
    const networkHtml = await networkDetail.text();
    assert.match(networkHtml, /Worqtra Job/);
    assert.match(networkHtml, new RegExp(`/opportunities/${opportunityId}`));

    const regularDetail = await fetch(`http://127.0.0.1:43123/jobs/${regularJobId}`, { headers: { cookie: adminCookie } });
    assert.equal((await regularDetail.text()).includes("Worqtra Job"), false);

    const schedule = await fetch(`http://127.0.0.1:43123/schedule?view=day&date=${todayKey()}`, { headers: { cookie: adminCookie } });
    assert.match(await schedule.text(), /Worqtra Job/);

    const techJobs = await fetch("http://127.0.0.1:43123/jobs", { headers: { cookie: techCookie } });
    const techJobsHtml = await techJobs.text();
    assert.match(techJobsHtml, /Worqtra Job/);
    assert.equal(techJobsHtml.includes("$185"), false);
    assert.equal(techJobsHtml.includes("Vendor Contract"), false);
    const techDetail = await fetch(`http://127.0.0.1:43123/jobs/${networkJobId}`, { headers: { cookie: techCookie } });
    const techDetailHtml = await techDetail.text();
    assert.match(techDetailHtml, /Worqtra Job/);
    assert.equal(techDetailHtml.includes(`/opportunities/${opportunityId}`), false);
    assert.equal(techDetailHtml.includes("$185"), false);
    assert.equal(techDetailHtml.includes("Vendor Contract"), false);

    const publicInvoice = await fetch(`http://127.0.0.1:43123/p/i/${invoiceToken}`);
    const publicHtml = await publicInvoice.text();
    assert.equal(publicHtml.includes("Worqtra Job"), false);
    assert.equal(publicHtml.includes("Worqtra"), false);
    const portal = await fetch(`http://127.0.0.1:43123/portal/${portalToken}/invoices/${invoiceId}`);
    const portalHtml = await portal.text();
    assert.equal(portalHtml.includes("Worqtra Job"), false);
    assert.equal(portalHtml.includes("Worqtra"), false);
  });
});
