import { randomBytes } from "crypto";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { deleteCompanyRecords, removeCompanyUploads } from "@/server/company-delete";
import { bootstrapDemoVendor } from "@/server/demo-vendor-bootstrap";
import { ensureMasterOwner } from "@/server/master-owner";

const DEMO_MASTER_EMAIL = "carlos.palacios@worqtra.test";

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function isTestEmail(email: string) {
  return email.trim().toLowerCase().endsWith(".test");
}

async function unusedPasswordHash() {
  return hashPassword(randomBytes(32).toString("hex"));
}

export async function bootstrapMasterAdmin(emailInput = process.env.MASTER_ADMIN_EMAIL ?? "", demoMasterEmail = DEMO_MASTER_EMAIL) {
  const email = normalizeEmail(emailInput);
  if (!email) return { status: "skipped" as const };
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.role !== "MASTER") {
      throw new Error(`MASTER_ADMIN_EMAIL ${email} belongs to a non-master user.`);
    }
    await ensureMasterOwner(email);
    return { status: "present" as const, userId: existing.id };
  }
  const demoMaster = await prisma.user.findUnique({ where: { email: demoMasterEmail } });
  if (demoMaster?.role === "MASTER") {
    const updated = await prisma.user.update({
      where: { id: demoMaster.id },
      data: {
        email,
        name: "Carlos Palacios",
        passwordHash: await unusedPasswordHash(),
        sessionEpoch: { increment: 1 },
      },
    });
    await ensureMasterOwner(email);
    return { status: "migrated" as const, userId: updated.id };
  }
  const created = await prisma.user.create({
    data: {
      email,
      name: "Carlos Palacios",
      passwordHash: await unusedPasswordHash(),
      role: "MASTER",
      isMasterOwner: true,
    },
  });
  await ensureMasterOwner(email);
  return { status: "created" as const, userId: created.id };
}

function companyIsDemoOnly(company: { name: string; users: { email: string }[] }) {
  if (company.users.length === 0) return false;
  if (company.users.every((user) => isTestEmail(user.email))) return true;
  const line = company.name === "Line Remodeling LLC" || company.name === "Line Remodeling";
  const harbor = company.name === "Harborlight Electric LLC" || company.name === "Harborlight Electric";
  if (line && company.users.every((user) => user.email.toLowerCase().endsWith("@lineremodeling.test"))) return true;
  if (harbor && company.users.every((user) => user.email.toLowerCase().endsWith("@harborlight.test"))) return true;
  return false;
}

export async function cleanupDemoData(
  masterEmail = process.env.MASTER_ADMIN_EMAIL ?? "",
  scope?: { companyIds?: string[]; userEmailIncludes?: string },
) {
  const protectedEmail = normalizeEmail(masterEmail);
  const companies = await prisma.company.findMany({
    where: scope?.companyIds ? { id: { in: scope.companyIds } } : undefined,
    include: { users: { select: { email: true } } },
  });
  let deletedCompanies = 0;
  for (const company of companies) {
    if (!companyIsDemoOnly(company)) continue;
    if (protectedEmail && company.users.some((user) => user.email.toLowerCase() === protectedEmail)) continue;
    await prisma.$transaction(async (tx) => {
      await deleteCompanyRecords(company.id, tx);
    });
    await removeCompanyUploads(company.id);
    deletedCompanies += 1;
  }
  const leftover = await prisma.user.findMany({
    where: {
      email: {
        endsWith: ".test",
        ...(scope?.userEmailIncludes ? { contains: scope.userEmailIncludes } : {}),
      },
      ...(protectedEmail ? { NOT: { email: protectedEmail } } : {}),
    },
    select: { id: true },
  });
  if (leftover.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: leftover.map((user) => user.id) } } });
  }
  return { deletedCompanies, deletedUsers: leftover.length };
}

export async function runProductionBootstrap() {
  if (process.env.SEED_DEMO === "true") {
    return { skipped: true as const, reason: "SEED_DEMO" };
  }
  const master = await bootstrapMasterAdmin();
  await ensureMasterOwner();
  let cleanup = { deletedCompanies: 0, deletedUsers: 0 };
  if (process.env.CLEANUP_DEMO_DATA === "true") {
    cleanup = await cleanupDemoData();
  }
  const demoVendor = await bootstrapDemoVendor();
  const demoNote =
    demoVendor.status === "skipped" ? "skipped" : `${demoVendor.status}; reset email ${demoVendor.reset}`;
  console.log(
    `Production bootstrap: master ${master.status}; deleted ${cleanup.deletedCompanies} demo companies and ${cleanup.deletedUsers} leftover .test users; demo vendor ${demoNote}.`,
  );
  return { skipped: false as const, master, cleanup, demoVendor };
}
