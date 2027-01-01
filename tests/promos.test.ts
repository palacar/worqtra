import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import { billedMonthlyCents, describePromo } from "../src/lib/billing";
import { AuthError, type Viewer } from "../src/lib/guards";
import { createTenant, getTenant, setTenantComped } from "../src/server/master";
import {
  createPromoCode,
  redeemPromoForCompany,
  revokeCompanyDiscount,
  revokePromoCode,
  validatePromoCode,
} from "../src/server/promos";
import { signupCompany } from "../src/server/signup";

const tag = `promo-${Date.now()}`;
const companyIds: string[] = [];
const promoIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string | null, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

let master: Viewer;

before(async () => {
  const passwordHash = await hash("promo-test", 4);
  await prisma.user.create({
    data: { id: `${tag}-master`, name: "Master", email: `master@${tag}.test`, passwordHash, role: "MASTER" },
  });
  master = viewer(`${tag}-master`, "MASTER", null, "Master");
});

after(async () => {
  await prisma.promoRedemption.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.billingEvent.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { OR: [{ companyId: { in: companyIds } }, { id: `${tag}-master` }] } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.promoCode.deleteMany({ where: { id: { in: promoIds } } });
  await prisma.$disconnect();
});

describe("comped companies and promo codes", () => {
  it("creates a comped company and revokes that status", async () => {
    const company = await createTenant(master, {
      name: `Comped ${tag}`,
      email: `comped@${tag}.test`,
      plan: "GROWTH",
      adminName: "Ada",
      adminEmail: `ada-comped@${tag}.test`,
      adminPassword: "Promo-test-1",
      acceptedLegal: true,
      comped: true,
    });
    companyIds.push(company.id);
    const created = await getTenant(master, company.id);
    assert.equal(created?.comped, true);
    assert.equal(created?.monthlyCents, 0);
    assert.equal(billedMonthlyCents(created!), 0);

    await setTenantComped(master, company.id, false);
    const revoked = await getTenant(master, company.id);
    assert.equal(revoked?.comped, false);
    assert.equal(revoked?.monthlyCents, 8999);
  });

  it("creates, validates, and redeems promo codes at signup", async () => {
    const forever = await createPromoCode(master, { code: `free${tag}`, percentOff: 100, durationType: "FOREVER" });
    const repeating = await createPromoCode(master, { code: `launch${tag}`, percentOff: 25, durationType: "REPEATING", durationMonths: 3 });
    const first = await createPromoCode(master, { code: `start${tag}`, percentOff: 10, durationType: "FIRST_MONTH" });
    promoIds.push(forever.id, repeating.id, first.id);

    assert.equal(describePromo(forever), "$0.00/mo forever");
    assert.equal((await validatePromoCode(forever.code, "STARTER")).description, "$0.00/mo forever");
    assert.equal((await validatePromoCode(repeating.code, "STARTER")).description, "25% off for 3 months");
    assert.equal((await validatePromoCode(first.code, "STARTER")).description, "10% off first month");
    assert.equal((await validatePromoCode(repeating.code, "STARTER")).monthlyCents, 3749);

    const signed = await signupCompany({
      name: `Signup ${tag}`,
      email: `signup@${tag}.test`,
      plan: "STARTER",
      adminName: "Sam",
      adminEmail: `sam@${tag}.test`,
      adminPassword: "Promo-test-1",
      acceptedLegal: true,
      promoCode: forever.code.toLowerCase(),
    });
    companyIds.push(signed.company.id);
    const company = await prisma.company.findUnique({ where: { id: signed.company.id } });
    assert.equal(company?.promoPercentOff, 100);
    assert.equal(billedMonthlyCents(company!), 0);

    await revokeCompanyDiscount(master, signed.company.id);
    const restored = await prisma.company.findUnique({ where: { id: signed.company.id } });
    assert.ok(restored?.promoRevokedAt);
    assert.equal(billedMonthlyCents(restored!), 4999);
  });

  it("enforces max uses, expiry, and revoked codes", async () => {
    const limited = await createPromoCode(master, {
      code: `once${tag}`,
      percentOff: 100,
      durationType: "FOREVER",
      maxRedemptions: 1,
    });
    const expired = await createPromoCode(master, {
      code: `old${tag}`,
      percentOff: 10,
      durationType: "FIRST_MONTH",
      expiresAt: "2020-01-01",
    });
    const revoked = await createPromoCode(master, { code: `gone${tag}`, percentOff: 100, durationType: "FOREVER" });
    promoIds.push(limited.id, expired.id, revoked.id);

    const first = await signupCompany({
      name: `Once ${tag}`,
      email: `once@${tag}.test`,
      plan: "STARTER",
      adminName: "One",
      adminEmail: `one@${tag}.test`,
      adminPassword: "Promo-test-1",
      acceptedLegal: true,
      promoCode: limited.code,
    });
    companyIds.push(first.company.id);
    await assert.rejects(() => validatePromoCode(limited.code), (error: unknown) => error instanceof AuthError);
    await assert.rejects(() => validatePromoCode(expired.code), (error: unknown) => error instanceof AuthError);
    await revokePromoCode(master, revoked.id);
    await assert.rejects(
      () =>
        signupCompany({
          name: `Gone ${tag}`,
          email: `gone@${tag}.test`,
          plan: "STARTER",
          adminName: "Gone",
          adminEmail: `gone-admin@${tag}.test`,
          adminPassword: "Promo-test-1",
      acceptedLegal: true,
          promoCode: revoked.code,
        }),
      (error: unknown) => error instanceof AuthError,
    );
    await assert.rejects(() => redeemPromoForCompany(first.company.id, limited.code, "STARTER"));
  });

  it("locks a plan, prices fixed and free discounts, and rejects a plan mismatch", async () => {
    const growth = await createPromoCode(master, {
      code: `growth${tag}`,
      discountType: "FIXED",
      amountOffCents: 2000,
      appliesToPlan: "GROWTH",
      durationType: "REPEATING",
      durationMonths: 12,
    });
    const free = await createPromoCode(master, {
      code: `comp${tag}`,
      discountType: "FREE",
      durationType: "FOREVER",
    });
    promoIds.push(growth.id, free.id);

    assert.equal(growth.appliesToPlan, "GROWTH");
    assert.equal((await validatePromoCode(growth.code, "GROWTH")).monthlyCents, 6999);
    await assert.rejects(() => validatePromoCode(growth.code, "STARTER"), (error: unknown) => error instanceof AuthError);
    assert.equal((await validatePromoCode(free.code, "BUSINESS")).monthlyCents, 0);

    const signed = await createTenant(master, {
      name: `Growth ${tag}`,
      email: `growth@${tag}.test`,
      plan: "GROWTH",
      adminName: "Gia",
      adminEmail: `gia@${tag}.test`,
      adminPassword: "Promo-test-1",
      acceptedLegal: true,
      promoCode: growth.code,
    });
    companyIds.push(signed.id);
    const company = await prisma.company.findUnique({ where: { id: signed.id } });
    assert.equal(company?.promoDiscountType, "FIXED");
    assert.equal(company?.promoAmountOffCents, 2000);
    assert.ok(company?.promoEndsAt);
    assert.equal(billedMonthlyCents(company!), 6999);

    await assert.rejects(
      () =>
        createTenant(master, {
          name: `Mismatch ${tag}`,
          email: `mismatch@${tag}.test`,
          plan: "STARTER",
          adminName: "Mia",
          adminEmail: `mia@${tag}.test`,
          adminPassword: "Promo-test-1",
      acceptedLegal: true,
          promoCode: growth.code,
        }),
      (error: unknown) => error instanceof AuthError,
    );
  });
});
