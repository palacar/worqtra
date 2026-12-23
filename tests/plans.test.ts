import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import { AuthError, type Viewer } from "../src/lib/guards";
import { PLANS, monthlyCents, seatLimit } from "../src/lib/plans";
import { saveClient } from "../src/server/clients";
import { setTenantPlan } from "../src/server/master";
import { createMember, updateMember } from "../src/server/team";
import { countStaffSeats } from "../src/server/seats";

const tag = `plans-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string | null, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

let admin: Viewer;
let master: Viewer;
let companyId = "";

before(async () => {
  const passwordHash = await hash("plan-seat", 4);
  const company = await prisma.company.create({
    data: { name: `Plans ${tag}`, slug: `plans-${tag}`, email: `office@${tag}.test`, plan: "STARTER", subscriptionStatus: "ACTIVE" },
  });
  companyId = company.id;
  companyIds.push(company.id);
  await prisma.user.create({
    data: { id: `${tag}-admin`, companyId, name: "Ada", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
  });
  await prisma.user.create({
    data: { id: `${tag}-master`, name: "Master", email: `master@${tag}.test`, passwordHash, role: "MASTER" },
  });
  admin = viewer(`${tag}-admin`, "ADMIN", companyId, "Ada");
  master = viewer(`${tag}-master`, "MASTER", null, "Master");
});

after(async () => {
  await prisma.billingEvent.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { OR: [{ companyId: { in: companyIds } }, { id: `${tag}-master` }] } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("staff seat limits", () => {
  it("defines the live Starter, Growth, and Business prices and caps", () => {
    assert.equal(PLANS.STARTER.baseCents, 4999);
    assert.equal(PLANS.GROWTH.baseCents, 8999);
    assert.equal(PLANS.BUSINESS.baseCents, 12499);
    assert.equal(seatLimit("STARTER"), 5);
    assert.equal(seatLimit("GROWTH"), 10);
    assert.equal(seatLimit("BUSINESS"), 20);
    assert.equal(monthlyCents("STARTER"), 4999);
    assert.equal(monthlyCents("GROWTH"), 8999);
    assert.equal(monthlyCents("BUSINESS"), 12499);
    assert.equal(PLANS.STARTER.envPrice, "STRIPE_PRICE_STARTER");
    assert.equal(PLANS.GROWTH.envPrice, "STRIPE_PRICE_GROWTH");
    assert.equal(PLANS.BUSINESS.envPrice, "STRIPE_PRICE_BUSINESS");
  });

  it("counts only active staff and never clients", async () => {
    await saveClient(admin, { name: "Portal Client", email: `client@${tag}.test`, phone: "", notes: "" });
    assert.equal(await countStaffSeats(companyId), 1);
    for (let index = 0; index < 4; index += 1) {
      await createMember(admin, {
        name: `Tech ${index}`,
        email: `tech${index}@${tag}.test`,
        role: "TECHNICIAN",
        password: "plan-seat-1",
        hourlyCostCents: 0,
      });
    }
    assert.equal(await countStaffSeats(companyId), 5);
    await assert.rejects(
      () =>
        createMember(admin, {
          name: "Sixth",
          email: `sixth@${tag}.test`,
          role: "MANAGER",
          password: "plan-seat-1",
          hourlyCostCents: 0,
        }),
      (error: unknown) => error instanceof AuthError,
    );
    const inactive = await prisma.user.findFirst({ where: { companyId, email: `tech0@${tag}.test` } });
    assert.ok(inactive);
    await updateMember(admin, inactive.id, { active: false });
    assert.equal(await countStaffSeats(companyId), 4);
    await createMember(admin, {
      name: "Replacement",
      email: `replacement@${tag}.test`,
      role: "TECHNICIAN",
      password: "plan-seat-1",
      hourlyCostCents: 0,
    });
    assert.equal(await countStaffSeats(companyId), 5);
    await assert.rejects(() => updateMember(admin, inactive.id, { active: true }), (error: unknown) => error instanceof AuthError);
  });

  it("blocks a plan change that is below the current staff count", async () => {
    await setTenantPlan(master, companyId, "GROWTH");
    const company = await prisma.company.findUnique({ where: { id: companyId } });
    assert.equal(company?.plan, "GROWTH");
    for (let index = 0; index < 5; index += 1) {
      await createMember(admin, {
        name: `Growth ${index}`,
        email: `growth${index}@${tag}.test`,
        role: "TECHNICIAN",
        password: "plan-seat-1",
        hourlyCostCents: 0,
      });
    }
    assert.equal(await countStaffSeats(companyId), 10);
    await assert.rejects(() => setTenantPlan(master, companyId, "STARTER"), (error: unknown) => error instanceof AuthError);
    await setTenantPlan(master, companyId, "BUSINESS");
    const business = await prisma.company.findUnique({ where: { id: companyId } });
    assert.equal(business?.plan, "BUSINESS");
  });
});
