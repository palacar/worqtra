import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import fs from "fs";
import path from "path";
import { prisma } from "../src/lib/db";
import { AuthError, type Viewer } from "../src/lib/guards";
import { addDateKey, todayKey } from "../src/lib/dates";
import { uploadsRoot } from "../src/lib/storage";
import { saveClient } from "../src/server/clients";
import { saveEstimate, getEstimate, listEstimates } from "../src/server/estimates";
import { createInvoiceFromEstimate, getInvoice, listInvoices, saveInvoice } from "../src/server/invoices";
import { createJob, getJob, listJobs } from "../src/server/jobs";
import { deleteTenant, openSupportWorkspace } from "../src/server/master";
import { getRequest, listRequests, saveRequest } from "../src/server/requests";
import { listSupportTickets, setSupportTicketStatus, submitSupportTicket } from "../src/server/support";

const tag = `mst-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string | null, name: string, supportMode = false): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test`, supportMode };
}

let master: Viewer;
let admin: Viewer;
let outsider: Viewer;
let companyId = "";
let doomedId = "";

before(async () => {
  const passwordHash = await hash("master-support-test", 4);
  const company = await prisma.company.create({
    data: { name: `Support ${tag}`, slug: `support-${tag}`, email: `office@${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  const doomed = await prisma.company.create({
    data: { name: `Doomed ${tag}`, slug: `doomed-${tag}`, email: `doomed@${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(company.id, doomed.id);
  companyId = company.id;
  doomedId = doomed.id;
  await prisma.user.createMany({
    data: [
      { id: `${tag}-master`, name: "Master", email: `master@${tag}.test`, passwordHash, role: "MASTER" },
      { id: `${tag}-admin`, companyId: company.id, name: "Ada", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
      { id: `${tag}-doomed`, companyId: doomed.id, name: "Dee", email: `dee@${tag}.test`, passwordHash, role: "ADMIN" },
    ],
  });
  master = viewer(`${tag}-master`, "MASTER", null, "Master");
  admin = viewer(`${tag}-admin`, "ADMIN", company.id, "Ada");
  outsider = viewer(`${tag}-admin`, "ADMIN", company.id, "Ada");
  const folder = path.join(uploadsRoot(), doomed.id);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, "logo-test.txt"), "logo");
  const doomedAdmin = viewer(`${tag}-doomed`, "ADMIN", doomed.id, "Dee");
  await saveClient(doomedAdmin, { name: "Doomed Client", email: "", phone: "", notes: "" });
});

after(async () => {
  await prisma.supportTicket.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.invoice.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.estimate.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.request.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { OR: [{ companyId: { in: companyIds } }, { id: `${tag}-master` }] } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("master support, suspension, and support inbox", () => {
  it("lets Master open a company workspace and blocks everyone else", async () => {
    const opened = await openSupportWorkspace(master, companyId);
    assert.equal(opened.id, companyId);
    const support = viewer(master.userId, "MASTER", companyId, "Master", true);
    const client = await saveClient(admin, { name: "Visible Client", email: "", phone: "", notes: "" });
    assert.ok(client);
    const listed = await listRequests(support);
    assert.equal(Array.isArray(listed), true);
    await assert.rejects(() => openSupportWorkspace(admin, companyId), AuthError);
    await assert.rejects(() => deleteTenant(admin, doomedId, `Doomed ${tag}`), AuthError);
    const exited = viewer(master.userId, "MASTER", null, "Master");
    await assert.rejects(() => listRequests(exited), AuthError);
  });

  it("deletes a company, its records, and its upload folder", async () => {
    await deleteTenant(master, doomedId, `Doomed ${tag}`);
    assert.equal(await prisma.company.findUnique({ where: { id: doomedId } }), null);
    assert.equal(await prisma.client.count({ where: { companyId: doomedId } }), 0);
    assert.equal(fs.existsSync(path.join(uploadsRoot(), doomedId)), false);
    companyIds.splice(companyIds.indexOf(doomedId), 1);
  });

  it("lets a suspended company read records and blocks new work", async () => {
    const client = await prisma.client.findFirstOrThrow({ where: { companyId, name: "Visible Client" } });
    const request = await saveRequest(admin, { clientId: client.id, title: "Existing request" });
    const quote = await saveEstimate(admin, {
      clientId: client.id,
      propertyId: null,
      title: "Existing quote",
      issueDate: todayKey(),
      expiryDate: addDateKey(todayKey(), 10),
      taxPercent: 0,
      discountType: "NONE",
      notes: "",
      terms: "",
      internalNote: "",
      lines: [{ description: "Labor", quantity: 1, unitPriceCents: 10000, taxable: false }],
    });
    assert.ok(request && quote);
    const job = await createJob(admin, { clientId: client.id, title: "Existing job" });
    await prisma.estimate.update({ where: { id: quote.id }, data: { status: "APPROVED" } });
    const invoice = await createInvoiceFromEstimate(admin, quote.id);
    assert.ok(invoice);

    await prisma.company.update({ where: { id: companyId }, data: { status: "SUSPENDED" } });
    assert.ok(await getRequest(admin, request.id));
    assert.ok(await getEstimate(admin, quote.id));
    assert.ok(await getJob(admin, job.id));
    assert.ok(await getInvoice(admin, invoice.id));
    assert.equal((await listEstimates(admin)).length > 0, true);
    assert.equal((await listJobs(admin)).length > 0, true);
    assert.equal((await listInvoices(admin)).length > 0, true);

    await assert.rejects(() => saveRequest(admin, { clientId: client.id, title: "Nope" }), /suspended/);
    await assert.rejects(
      () =>
        saveEstimate(admin, {
          clientId: client.id,
          propertyId: null,
          title: "Nope",
          issueDate: todayKey(),
          expiryDate: addDateKey(todayKey(), 10),
          taxPercent: 0,
          discountType: "NONE",
          notes: "",
          terms: "",
          internalNote: "",
          lines: [{ description: "Labor", quantity: 1, unitPriceCents: 10000, taxable: false }],
        }),
      /suspended/,
    );
    await assert.rejects(() => createJob(admin, { clientId: client.id, title: "Nope" }), /suspended/);
    await assert.rejects(
      () =>
        saveInvoice(admin, {
          clientId: client.id,
          propertyId: null,
          title: "Nope",
          issueDate: todayKey(),
          dueDate: addDateKey(todayKey(), 14),
          taxPercent: 0,
          discountType: "NONE",
          notes: "",
          terms: "",
          internalNote: "",
          lines: [{ description: "Labor", quantity: 1, unitPriceCents: 10000, taxable: false }],
        }),
      /suspended/,
    );

    const support = viewer(master.userId, "MASTER", companyId, "Master", true);
    const helped = await saveRequest(support, { clientId: client.id, title: "Master helped" });
    assert.ok(helped);
    await prisma.company.update({ where: { id: companyId }, data: { status: "ACTIVE" } });
  });

  it("accepts a support ticket while suspended and lets Master resolve it", async () => {
    await prisma.company.update({ where: { id: companyId }, data: { status: "SUSPENDED" } });
    const ticket = await submitSupportTicket(admin, {
      companyName: `Support ${tag}`,
      contactEmail: `ada@${tag}.test`,
      message: "Please help us review a quote.",
    });
    assert.equal(ticket.status, "OPEN");
    const inbox = await listSupportTickets(master);
    assert.equal(inbox.some((row) => row.id === ticket.id), true);
    await assert.rejects(() => listSupportTickets(admin), AuthError);
    const resolved = await setSupportTicketStatus(master, ticket.id, "RESOLVED");
    assert.equal(resolved.status, "RESOLVED");
    const reopened = await setSupportTicketStatus(master, ticket.id, "OPEN");
    assert.equal(reopened.status, "OPEN");
    await prisma.company.update({ where: { id: companyId }, data: { status: "ACTIVE" } });
  });
});
