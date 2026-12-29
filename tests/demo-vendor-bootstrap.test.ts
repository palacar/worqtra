import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { prisma } from "../src/lib/db";
import { hashPassword, verifyPassword } from "../src/lib/password";
import { loginAction } from "../src/server/actions";
import {
  DEMO_ACCEPTED_WORK_ORDER,
  DEMO_OPEN_WORK_ORDER,
  DEMO_VENDOR_NAME,
  DEMO_VENDOR_SLUG,
  DEMO_VENDOR_TECH_EMAIL,
  bootstrapDemoVendor,
} from "../src/server/demo-vendor-bootstrap";
import { requestPasswordReset } from "../src/server/password-reset";

const tag = `dvendor-${Date.now()}`;
const demoEmail = `request+${tag}@lineremodeling.com`;
const realEmail = `real-${tag}@example.com`;
let masterId = "";
let realCompanyId = "";

before(async () => {
  const master = await prisma.user.create({
    data: {
      name: "Demo Bootstrap Master",
      email: `master-${tag}@worqtra.com`,
      passwordHash: await hashPassword("master-pass-ok"),
      role: "MASTER",
      isMasterOwner: false,
    },
  });
  masterId = master.id;
  const real = await prisma.company.create({
    data: { name: `Real Co ${tag}`, slug: `real-co-${tag}`, email: realEmail, plan: "STARTER", subscriptionStatus: "ACTIVE" },
  });
  realCompanyId = real.id;
  await prisma.user.create({
    data: {
      companyId: real.id,
      name: "Real Admin",
      email: realEmail,
      passwordHash: await hashPassword("real-password"),
      role: "ADMIN",
    },
  });
});

after(async () => {
  const company = await prisma.company.findUnique({ where: { slug: DEMO_VENDOR_SLUG } });
  const opportunityIds = (
    await prisma.workOpportunity.findMany({
      where: { workOrderNumber: { in: [DEMO_OPEN_WORK_ORDER, DEMO_ACCEPTED_WORK_ORDER] } },
      select: { id: true, linkedJobId: true },
    })
  );
  await prisma.workOpportunityMessage.deleteMany({ where: { opportunityId: { in: opportunityIds.map((row) => row.id) } } });
  await prisma.workOpportunityTarget.deleteMany({ where: { opportunityId: { in: opportunityIds.map((row) => row.id) } } });
  await prisma.workOpportunity.deleteMany({ where: { id: { in: opportunityIds.map((row) => row.id) } } });
  if (company) {
    await prisma.visit.deleteMany({ where: { companyId: company.id } });
    await prisma.job.deleteMany({ where: { companyId: company.id } });
    await prisma.property.deleteMany({ where: { companyId: company.id } });
    await prisma.client.deleteMany({ where: { companyId: company.id } });
    await prisma.passwordResetToken.deleteMany({ where: { user: { companyId: company.id } } });
    await prisma.user.deleteMany({ where: { companyId: company.id } });
    await prisma.company.delete({ where: { id: company.id } });
  }
  await prisma.user.deleteMany({ where: { email: DEMO_VENDOR_TECH_EMAIL } });
  await prisma.user.deleteMany({ where: { companyId: realCompanyId } });
  await prisma.company.deleteMany({ where: { id: realCompanyId } });
  await prisma.user.deleteMany({ where: { id: masterId } });
  await prisma.$disconnect();
});

describe("demo vendor bootstrap", () => {
  it("skips when DEMO_VENDOR_EMAIL is empty", async () => {
    const result = await bootstrapDemoVendor("");
    assert.equal(result.status, "skipped");
    assert.equal(await prisma.company.findUnique({ where: { slug: DEMO_VENDOR_SLUG } }), null);
  });

  it("creates the approved demo vendor, work orders, and a plus-address owner without duplicating on rerun", async () => {
    const first = await bootstrapDemoVendor(demoEmail);
    assert.equal(first.status, "created");
    assert.equal(first.reset, "sent");

    const company = await prisma.company.findUniqueOrThrow({ where: { slug: DEMO_VENDOR_SLUG } });
    assert.equal(company.name, DEMO_VENDOR_NAME);
    assert.equal(company.city, "Denver");
    assert.equal(company.state, "CO");
    assert.equal(company.plan, "GROWTH");
    assert.equal(company.comped, true);
    assert.equal(company.status, "ACTIVE");
    assert.equal(company.workNetworkOptIn, true);
    assert.equal(company.vendorStatus, "APPROVED");
    assert.deepEqual(company.vendorTrades, ["General Maintenance", "Plumbing", "Painting"]);
    assert.deepEqual(company.vendorStates, ["CO"]);
    assert.deepEqual(company.vendorCities, ["Denver", "Aurora", "Lakewood"]);
    assert.ok(company.w9FilePath);
    assert.ok(company.coiFilePath);

    const owner = await prisma.user.findUniqueOrThrow({ where: { email: demoEmail } });
    assert.equal(owner.name, "Demo Owner");
    assert.equal(owner.role, "ADMIN");
    assert.equal(owner.companyId, company.id);
    const tokens = await prisma.passwordResetToken.count({ where: { userId: owner.id } });
    assert.equal(tokens, 1);

    const tech = await prisma.user.findUniqueOrThrow({ where: { email: DEMO_VENDOR_TECH_EMAIL } });
    assert.equal(tech.role, "TECHNICIAN");
    assert.equal(tech.companyId, company.id);

    const open = await prisma.workOpportunity.findUniqueOrThrow({ where: { workOrderNumber: DEMO_OPEN_WORK_ORDER } });
    assert.equal(open.status, "OPEN");
    assert.equal(open.payoutCents, 18500);
    assert.ok(open.expiresAt.getTime() > Date.now() + 40 * 60 * 60 * 1000);
    const openTarget = await prisma.workOpportunityTarget.findUnique({
      where: { opportunityId_companyId: { opportunityId: open.id, companyId: company.id } },
    });
    assert.ok(openTarget);

    const accepted = await prisma.workOpportunity.findUniqueOrThrow({
      where: { workOrderNumber: DEMO_ACCEPTED_WORK_ORDER },
      include: { linkedJob: { include: { visits: true } }, messages: true },
    });
    assert.equal(accepted.status, "ACCEPTED");
    assert.equal(accepted.acceptedCompanyId, company.id);
    assert.equal(accepted.payoutCents, 24000);
    assert.ok(accepted.linkedJobId);
    assert.equal(accepted.linkedJob?.status, "SCHEDULED");
    assert.equal(accepted.linkedJob?.visits.length, 1);
    assert.equal(accepted.messages.length, 1);

    const reset = await requestPasswordReset(demoEmail);
    assert.equal(reset.sent, true);
    assert.equal(reset.notice.includes("reset"), true);

    await prisma.user.update({
      where: { id: owner.id },
      data: { passwordHash: await hashPassword("demo-owner-pass") },
    });
    const second = await bootstrapDemoVendor(demoEmail);
    assert.equal(second.status, "present");
    assert.equal(second.reset, "skipped");
    assert.equal(await prisma.company.count({ where: { slug: DEMO_VENDOR_SLUG } }), 1);
    assert.equal(await prisma.user.count({ where: { email: demoEmail } }), 1);
    assert.equal(await prisma.workOpportunity.count({ where: { workOrderNumber: { in: [DEMO_OPEN_WORK_ORDER, DEMO_ACCEPTED_WORK_ORDER] } } }), 2);
    const kept = await prisma.user.findUniqueOrThrow({ where: { email: demoEmail } });
    assert.equal(await verifyPassword("demo-owner-pass", kept.passwordHash), true);

    const real = await prisma.company.findUniqueOrThrow({ where: { id: realCompanyId } });
    assert.equal(real.name, `Real Co ${tag}`);
    assert.equal(real.vendorStatus, "NOT_ENROLLED");
  });

  it("refuses to reuse an email that belongs to another company", async () => {
    await assert.rejects(() => bootstrapDemoVendor(realEmail), /different account/);
    const real = await prisma.user.findUniqueOrThrow({ where: { email: realEmail } });
    assert.equal(real.companyId, realCompanyId);
  });

  it("looks up plus-addressed emails for login", async () => {
    const owner = await prisma.user.findUniqueOrThrow({ where: { email: demoEmail } });
    assert.equal(owner.email.includes("+"), true);
    const found = await prisma.user.findUnique({ where: { email: demoEmail.trim().toLowerCase() } });
    assert.equal(found?.id, owner.id);
    assert.equal(typeof loginAction, "function");
  });
});
