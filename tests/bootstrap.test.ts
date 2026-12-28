import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { prisma } from "../src/lib/db";
import { hashPassword, verifyPassword } from "../src/lib/password";
import { DEMO_PASSWORD } from "../src/lib/demo-accounts";
import { bootstrapMasterAdmin, cleanupDemoData } from "../src/server/production-bootstrap";
import { ensureMasterOwner } from "../src/server/master-owner";

const tag = `boot-${Date.now()}`;
const masterEmail = `owner-${tag}@worqtra.com`;
const companyIds: string[] = [];
const userIds: string[] = [];

before(async () => {
  const demoHash = await hashPassword(DEMO_PASSWORD);
  const created = await prisma.user.create({
    data: { name: "Carlos Palacios", email: `demo-master-${tag}@worqtra.test`, passwordHash: demoHash, role: "MASTER" },
  });
  userIds.push(created.id);
  const demo = await prisma.company.create({
    data: { name: `Demo ${tag}`, slug: `demo-${tag}`, email: `office@${tag}.test` },
  });
  const real = await prisma.company.create({
    data: { name: `Real ${tag}`, slug: `real-${tag}`, email: `office@${tag}.com` },
  });
  companyIds.push(demo.id, real.id);
  await prisma.user.createMany({
    data: [
      { companyId: demo.id, name: "Demo Admin", email: `admin@${tag}.test`, passwordHash: demoHash, role: "ADMIN" },
      { companyId: real.id, name: "Real Admin", email: `admin@${tag}.example`, passwordHash: demoHash, role: "ADMIN" },
    ],
  });
});

after(async () => {
  await prisma.user.deleteMany({
    where: {
      OR: [
        { email: masterEmail },
        { email: { endsWith: `${tag}.test` } },
        { email: { endsWith: `${tag}.example` } },
        { id: { in: userIds } },
      ],
    },
  });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await ensureMasterOwner();
  await prisma.$disconnect();
});

describe("production master bootstrap and demo cleanup", () => {
  it("migrates the demo master once and leaves an existing master password untouched", async () => {
    const first = await bootstrapMasterAdmin(masterEmail, `demo-master-${tag}@worqtra.test`);
    assert.equal(first.status, "migrated");
    const migrated = await prisma.user.findUnique({ where: { email: masterEmail } });
    assert.equal(migrated?.name, "Carlos Palacios");
    assert.equal(migrated?.role, "MASTER");
    assert.equal(await verifyPassword(DEMO_PASSWORD, migrated!.passwordHash), false);
    assert.equal(await prisma.user.findUnique({ where: { email: `demo-master-${tag}@worqtra.test` } }), null);

    await prisma.user.update({
      where: { id: migrated!.id },
      data: { passwordHash: await hashPassword("private-master-password") },
    });
    const second = await bootstrapMasterAdmin(masterEmail);
    assert.equal(second.status, "present");
    const kept = await prisma.user.findUnique({ where: { email: masterEmail } });
    assert.equal(await verifyPassword("private-master-password", kept!.passwordHash), true);
  });

  it("deletes only exclusive .test demo companies and leftover .test users", async () => {
    const result = await cleanupDemoData(masterEmail, { companyIds, userEmailIncludes: tag });
    assert.ok(result.deletedCompanies >= 1);
    assert.equal(await prisma.company.findFirst({ where: { slug: `demo-${tag}` } }), null);
    assert.ok(await prisma.company.findFirst({ where: { slug: `real-${tag}` } }));
    assert.equal(await prisma.user.findFirst({ where: { email: `admin@${tag}.test` } }), null);
    assert.ok(await prisma.user.findFirst({ where: { email: `admin@${tag}.example` } }));
    assert.ok(await prisma.user.findUnique({ where: { email: masterEmail } }));
  });
});
