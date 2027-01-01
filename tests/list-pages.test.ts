import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { dateRangeFor, parseListQuery } from "../src/lib/list-query";
import { saveClient } from "../src/server/clients";
import { saveRequest } from "../src/server/requests";
import { createJob } from "../src/server/jobs";
import { listJobsPage, listRequestsPage } from "../src/server/list-pages";

const tag = `lists-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

let admin: Viewer;
let tech: Viewer;
let clientId = "";

before(async () => {
  const passwordHash = await hash("list-test", 4);
  const company = await prisma.company.create({
    data: { name: `List Co ${tag}`, slug: `list-co-${tag}`, email: `list@${tag}.test`, plan: "GROWTH", subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(company.id);
  await prisma.user.createMany({
    data: [
      { id: `${tag}-admin`, companyId: company.id, name: "Ada Admin", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
      { id: `${tag}-tech`, companyId: company.id, name: "Theo Tech", email: `theo@${tag}.test`, passwordHash, role: "TECHNICIAN" },
    ],
  });
  admin = viewer(`${tag}-admin`, "ADMIN", company.id, "Ada");
  tech = viewer(`${tag}-tech`, "TECHNICIAN", company.id, "Theo");
  const client = await saveClient(admin, { name: "Zed Client", email: "zed@example.test", phone: "5125550100", notes: "" });
  assert.ok(client);
  clientId = client.id;
});

after(async () => {
  await prisma.visit.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.request.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.property.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("list pages", () => {
  it("parses filters and builds Chicago date ranges", () => {
    const query = parseListQuery({ status: "NEW", date: "WEEK", sort: "client", dir: "asc", page: "2", q: "gate" }, { sort: "date" });
    assert.equal(query.status, "NEW");
    assert.equal(query.page, 2);
    assert.deepEqual(dateRangeFor({ date: "TODAY", from: "", to: "" }, "2027-01-01"), { from: "2027-01-01", to: "2027-01-01" });
    assert.deepEqual(dateRangeFor({ date: "LAST_WEEK", from: "", to: "" }, "2027-01-01"), { from: "2026-12-21", to: "2026-12-27" });
    assert.deepEqual(dateRangeFor({ date: "CUSTOM", from: "2026-12-02", to: "2026-12-01" }, "2027-01-01"), { from: "2026-12-01", to: "2026-12-02" });
  });

  it("filters, sorts, and pages requests on the server", async () => {
    const first = await saveRequest(admin, { clientId, title: "Alpha gate", description: "Gate" });
    const second = await saveRequest(admin, { clientId, title: "Beta fence", description: "Fence" });
    assert.ok(first && second);
    await prisma.request.update({ where: { id: first.id }, data: { status: "NEW", createdAt: new Date("2026-12-01T18:00:00.000Z") } });
    await prisma.request.update({ where: { id: second.id }, data: { status: "CONVERTED", createdAt: new Date("2026-12-20T18:00:00.000Z") } });

    const filtered = await listRequestsPage(admin, parseListQuery({ status: "NEW" }, { sort: "date", dir: "desc" }));
    assert.equal(filtered.total, 1);
    assert.equal(filtered.rows[0]?.title, "Alpha gate");

    const sorted = await listRequestsPage(admin, parseListQuery({ sort: "title", dir: "asc" }, { sort: "date", dir: "desc" }));
    assert.deepEqual(sorted.rows.map((row) => row.title), ["Alpha gate", "Beta fence"]);

    const searched = await listRequestsPage(admin, parseListQuery({ q: "fence" }, { sort: "date", dir: "desc" }));
    assert.equal(searched.total, 1);
    assert.equal(searched.rows[0]?.title, "Beta fence");
  });

  it("keeps technician job lists scoped and free of pricing fields", async () => {
    const mine = await createJob(admin, { clientId, title: "Theo job" });
    const other = await createJob(admin, { clientId, title: "Office job" });
    await prisma.job.update({ where: { id: mine.id }, data: { assignedTechnicianId: tech.userId } });

    const listed = await listJobsPage(tech, parseListQuery({}, { sort: "date", dir: "desc" }));
    assert.equal(listed.rows.some((job) => job.id === mine.id), true);
    assert.equal(listed.rows.some((job) => job.id === other.id), false);
    assert.equal(listed.rows.some((job) => "totalCents" in job || "estimate" in job), false);
  });
});
