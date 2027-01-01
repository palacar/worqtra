import "dotenv/config";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import { AuthError, type Viewer } from "../src/lib/guards";
import { signSession, SESSION_COOKIE } from "../src/lib/jwt";
import { navFor } from "../src/lib/nav";
import { can, technicianForbiddenPath } from "../src/lib/permissions";
import { todayKey } from "../src/lib/dates";
import { createExpense, listExpenses } from "../src/server/expenses";
import { saveClient } from "../src/server/clients";
import { createJob } from "../src/server/jobs";

const tag = `techprice-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

function source(file: string) {
  return readFileSync(path.join(process.cwd(), file), "utf8");
}

let admin: Viewer;
let tech: Viewer;
let techUserId = "";

before(async () => {
  const passwordHash = await hash("tech-price", 4);
  const company = await prisma.company.create({
    data: { name: `Price ${tag}`, slug: `price-${tag}`, email: `office@${tag}.test`, plan: "GROWTH", subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(company.id);
  await prisma.user.createMany({
    data: [
      { id: `${tag}-admin`, companyId: company.id, name: "Ada", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
      { id: `${tag}-tech`, companyId: company.id, name: "Ty", email: `ty@${tag}.test`, passwordHash, role: "TECHNICIAN", hourlyCostCents: 4500 },
    ],
  });
  admin = viewer(`${tag}-admin`, "ADMIN", company.id, "Ada");
  tech = viewer(`${tag}-tech`, "TECHNICIAN", company.id, "Ty");
  techUserId = tech.userId;
  const client = await saveClient(admin, { name: "Price Client", email: "", phone: "", notes: "" });
  assert.ok(client);
  await createJob(admin, { clientId: client.id, title: "Assigned price job" });
});

after(async () => {
  await prisma.expense.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("technician pricing lockdown", () => {
  it("hides expenses from technician navigation and blocks expense reads and writes", async () => {
    assert.equal(navFor("TECHNICIAN").some((item) => item.href === "/expenses" || item.label === "Expenses"), false);
    assert.equal(can("TECHNICIAN", "expenses.view"), false);
    assert.equal(can("MANAGER", "expenses.view"), true);
    assert.equal(can("ADMIN", "expenses.view"), true);
    assert.equal(technicianForbiddenPath("/expenses"), true);
    assert.equal(technicianForbiddenPath("/api/expenses"), true);
    await assert.rejects(() => listExpenses(tech), (error: unknown) => error instanceof AuthError);
    await assert.rejects(
      () =>
        createExpense(
          tech,
          { amountCents: 2500, category: "Materials", vendor: "Supply", spentOn: todayKey(), jobId: null },
          null,
        ),
      (error: unknown) => error instanceof AuthError,
    );
    const listed = await listExpenses(admin);
    assert.equal(Array.isArray(listed), true);
  });

  it("keeps technician copy free of billing and pricing language", () => {
    const dashboard = source("src/app/(workspace)/dashboard/page.tsx");
    const jobs = source("src/app/(workspace)/jobs/page.tsx");
    const timesheets = source("src/app/(workspace)/timesheets/page.tsx");
    const settings = source("src/app/(workspace)/settings/page.tsx");
    const layout = source("src/app/(workspace)/layout.tsx");
    const nav = source("src/lib/nav.ts");
    const i18n = source("src/lib/i18n.ts");

    assert.match(i18n, /Your visits on the board and hours logged\./);
    assert.match(i18n, /Jobs assigned to you\./);
    assert.match(i18n, /Clock in to General shift and track your hours\./);
    assert.match(i18n, /Send a support note if you need help with the app\./);
    assert.match(i18n, /Search assigned jobs\.\.\./);
    assert.match(dashboard, /todaySubtitle/);
    assert.match(jobs, /jobsSubtitle/);
    assert.match(timesheets, /myHoursSubtitle/);
    assert.match(i18n, /Clock in to General shift and track your hours\./);
    assert.match(settings, /supportSubtitle/);
    assert.match(settings, /settings\.technician/);
    assert.match(layout, /searchAssigned/);
    assert.equal(navFor("TECHNICIAN").some((item) => /expense/i.test(item.label) || item.href === "/expenses"), false);
    assert.match(nav, /href: "\/expenses", label: "Expenses"/);
  });

  it("returns 403 when a technician opens expenses pages or APIs", async () => {
    const health = await fetch("http://127.0.0.1:43123/api/health").catch(() => null);
    if (!health?.ok) {
      assert.fail("The app must be running on port 43123 to verify technician 403 responses.");
    }
    const cookie = `${SESSION_COOKIE}=${await signSession(techUserId, "TECHNICIAN")}`;
    for (const route of ["/expenses", "/api/expenses"]) {
      const response = await fetch(`http://127.0.0.1:43123${route}`, {
        headers: { cookie },
        redirect: "manual",
      });
      assert.equal(response.status, 403, `${route} should be forbidden for technicians`);
    }

    const pages = ["/dashboard", "/jobs", "/timesheets", "/settings", "/schedule"];
    for (const route of pages) {
      const response = await fetch(`http://127.0.0.1:43123${route}`, { headers: { cookie } });
      assert.equal(response.status, 200, `${route} should stay open for technicians`);
      const html = await response.text();
      const visible = html
        .replace(/<script[\s\S]*?<\/script>/g, "")
        .replace(/\$ACTION_ID_[a-zA-Z0-9]+/g, "")
        .replace(/\$L?\d+/g, "");
      assert.doesNotMatch(html, /Worqtra plan/);
      assert.doesNotMatch(html, /hourlyCostCents/);
      assert.doesNotMatch(html, /defaultTaxPercent/);
      assert.doesNotMatch(html, /invoiceTerms/);
      assert.doesNotMatch(visible, /\$\d+\.\d{2}/);
      assert.doesNotMatch(visible, /job cost/);
      if (route === "/settings") {
        assert.match(html, /Send a support note if you need help with the app\./);
        assert.doesNotMatch(html, /email templates/i);
        assert.doesNotMatch(html, /\$99\.00/);
      }
      if (route === "/dashboard") assert.match(html, /Your visits on the board and hours logged\./);
      if (route === "/jobs") assert.match(html, /Jobs assigned to you\./);
      if (route === "/timesheets") assert.match(html, /Your General shift punches, hours, and locations/);
      assert.match(html, /Search assigned jobs\.\.\./);
    }
  });
});
