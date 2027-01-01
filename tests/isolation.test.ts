import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { addDateKey, todayKey } from "../src/lib/dates";
import { saveClient } from "../src/server/clients";
import { decideEstimateByToken, saveEstimate } from "../src/server/estimates";
import { createJobFromEstimate } from "../src/server/jobs";
import { createInvoiceFromEstimate, getInvoice, payInvoiceByToken, recordPayment } from "../src/server/invoices";
import { getJob, listJobs } from "../src/server/jobs";
import { listClients } from "../src/server/clients";
import { reviewTimeEntry } from "../src/server/time";
import { listVisits } from "../src/server/schedule";
import { AuthError } from "../src/lib/guards";

const tag = `iso-${Date.now()}`;
const ids: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string | null, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

before(async () => {
  const passwordHash = await hash("isolation-test", 4);
  const companyA = await prisma.company.create({
    data: { name: `Alpha ${tag}`, slug: `alpha-${tag}`, email: `a@${tag}.test`, plan: "GROWTH", subscriptionStatus: "ACTIVE" },
  });
  const companyB = await prisma.company.create({
    data: { name: `Beta ${tag}`, slug: `beta-${tag}`, email: `b@${tag}.test` },
  });
  ids.push(companyA.id, companyB.id);
  await prisma.user.createMany({
    data: [
      { id: `${tag}-admin-a`, companyId: companyA.id, name: "Ada Admin", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
      { id: `${tag}-tech-a`, companyId: companyA.id, name: "Theo Tech", email: `theo@${tag}.test`, passwordHash, role: "TECHNICIAN" },
      { id: `${tag}-admin-b`, companyId: companyB.id, name: "Bea Admin", email: `bea@${tag}.test`, passwordHash, role: "ADMIN" },
    ],
  });
});

after(async () => {
  await prisma.payment.deleteMany({ where: { companyId: { in: ids } } });
  await prisma.invoiceLine.deleteMany({ where: { invoice: { companyId: { in: ids } } } });
  await prisma.invoice.deleteMany({ where: { companyId: { in: ids } } });
  await prisma.job.deleteMany({ where: { companyId: { in: ids } } });
  await prisma.estimateLine.deleteMany({ where: { estimate: { companyId: { in: ids } } } });
  await prisma.estimate.deleteMany({ where: { companyId: { in: ids } } });
  await prisma.timeEntryAudit.deleteMany({ where: { companyId: { in: ids } } });
  await prisma.timeEntry.deleteMany({ where: { companyId: { in: ids } } });
  await prisma.property.deleteMany({ where: { companyId: { in: ids } } });
  await prisma.client.deleteMany({ where: { companyId: { in: ids } } });
  await prisma.user.deleteMany({ where: { companyId: { in: ids } } });
  await prisma.company.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

describe("tenant isolation and permissions", () => {
  it("keeps estimates, invoices, and jobs inside the company", async () => {
    const adminA = viewer(`${tag}-admin-a`, "ADMIN", ids[0], "Ada");
    const adminB = viewer(`${tag}-admin-b`, "ADMIN", ids[1], "Bea");
    const techA = viewer(`${tag}-tech-a`, "TECHNICIAN", ids[0], "Theo");
    const client = await saveClient(adminA, { name: "Private Client", email: "", phone: "", notes: "secret" });
    assert.ok(client);
    const estimate = await saveEstimate(adminA, {
      clientId: client.id,
      propertyId: null,
      title: "Private estimate",
      issueDate: todayKey(),
      expiryDate: addDateKey(todayKey(), 10),
      taxPercent: 8.25,
      discountType: "NONE",
      notes: "Hidden from the other company",
      terms: "Due on approval",
      internalNote: "staff only",
      lines: [{ description: "Labor", quantity: 2, unitPriceCents: 15000, taxable: true }],
    });
    assert.ok(estimate);
    await prisma.estimate.update({ where: { id: estimate.id }, data: { status: "SENT" } });
    await decideEstimateByToken(estimate.publicToken, "APPROVED", "Private Client", "Yes");
    const job = await createJobFromEstimate(adminA, estimate.id);
    await prisma.job.update({ where: { id: job.id }, data: { assignedTechnicianId: techA.userId } });
    const invoice = await createInvoiceFromEstimate(adminA, estimate.id);
    assert.ok(invoice);
    await assert.rejects(() => payInvoiceByToken(invoice.publicToken, { amountCents: 1, payerName: "X", baseUrl: "http://localhost" }), /not active|draft/i);
    await prisma.invoice.update({ where: { id: invoice.id }, data: { status: "SENT" } });
    await assert.rejects(
      () => payInvoiceByToken(invoice.publicToken, { amountCents: invoice.totalCents + 50, payerName: "Private Client", baseUrl: "http://localhost" }),
      /more than the balance/,
    );
    await assert.rejects(
      () => payInvoiceByToken(invoice.publicToken, { amountCents: Math.min(1000, invoice.balanceCents), payerName: "Private Client", baseUrl: "http://localhost" }),
      /Card checkout is not available/,
    );
    const unpaid = await prisma.invoice.findUnique({ where: { id: invoice.id } });
    assert.equal(unpaid?.amountPaidCents, 0);

    assert.equal(await getInvoice(adminB, invoice.id), null);
    const leaked = await listClients(adminB);
    assert.equal(leaked.some((row) => row.name === "Private Client"), false);
    const own = await listClients(adminA);
    assert.equal(own.some((row) => row.id === client.id), true);

    const techJobs = await listJobs(techA);
    assert.ok(techJobs.some((row) => row.id === job.id));
    const stranger = await prisma.job.create({
      data: {
        companyId: ids[0],
        clientId: client.id,
        number: `JOB-${tag}`,
        title: "Not Theo's job",
        createdById: adminA.userId,
      },
    });
    assert.equal(await getJob(techA, stranger.id), null);
    assert.equal(await getJob(adminB, job.id), null);

    await assert.rejects(
      () => reviewTimeEntry(techA, "missing", "APPROVED"),
      (error: unknown) => error instanceof AuthError,
    );
    await assert.rejects(() => listVisits(adminB, todayKey(), todayKey(), techA.userId), /not in your company/);
    await recordPayment(adminA, invoice.id, {
      amountCents: 1,
      method: "CASH",
      receivedAt: todayKey(),
    }).catch(() => undefined);
  });

  it("blocks writes while a company is suspended", async () => {
    const adminA = viewer(`${tag}-admin-a`, "ADMIN", ids[0], "Ada");
    await prisma.company.update({ where: { id: ids[0] }, data: { status: "SUSPENDED" } });
    await assert.rejects(() => saveClient(adminA, { name: "Should fail", email: "", phone: "", notes: "" }), /suspended/);
    await prisma.company.update({ where: { id: ids[0] }, data: { status: "ACTIVE" } });
  });
});
