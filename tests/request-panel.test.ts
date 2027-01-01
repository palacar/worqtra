import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { saveClient } from "../src/server/clients";
import { ensureEstimateForRequest } from "../src/server/estimates";
import { loadRequestPanel } from "../src/server/request-panel";
import { saveRequest } from "../src/server/requests";

const tag = `reqpanel-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, companyId: string, name: string): Viewer {
  return { userId, role: "ADMIN", companyId, name, email: `${name}@${tag}.test` };
}

let adminA: Viewer;
let adminB: Viewer;
let requestId = "";

before(async () => {
  const passwordHash = await hash("PanelTest!234", 4);
  for (const label of ["a", "b"] as const) {
    const company = await prisma.company.create({
      data: { name: `Panel ${label} ${tag}`, slug: `panel-${label}-${tag}`, email: `${label}-${tag}@test.local` },
    });
    companyIds.push(company.id);
    const user = await prisma.user.create({
      data: { email: `admin-${label}-${tag}@test.local`, name: `Admin ${label}`, role: "ADMIN", companyId: company.id, passwordHash },
    });
    if (label === "a") adminA = viewer(user.id, company.id, "Admin A");
    else adminB = viewer(user.id, company.id, "Admin B");
  }
  const client = await saveClient(adminA, { name: "Panel Client", email: `client-${tag}@test.local` });
  assert.ok(client);
  const request = await saveRequest(adminA, {
    clientId: client.id,
    title: "Broken latch",
    description: "Gate latch sticks in rain",
  });
  assert.ok(request);
  requestId = request.id;
});

after(async () => {
  await prisma.estimateLine.deleteMany({ where: { estimate: { companyId: { in: companyIds } } } });
  await prisma.estimate.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.request.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
});

describe("request panel", () => {
  it("loads the linked request for the owning company and hides it from another company", async () => {
    const quote = await ensureEstimateForRequest(adminA, requestId);
    assert.equal(quote.requestId, requestId);
    assert.equal(quote.title, "");
    const panel = await loadRequestPanel(adminA, quote.requestId);
    assert.equal(panel?.title, "Broken latch");
    assert.match(panel?.description ?? "", /Gate latch/);
    assert.equal(await loadRequestPanel(adminB, quote.requestId), null);
  });
});
