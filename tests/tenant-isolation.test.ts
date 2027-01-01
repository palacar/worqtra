import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { saveClient, getClient } from "../src/server/clients";
import { getEstimate, saveEstimate } from "../src/server/estimates";
import { getInvoice, createInvoiceFromJob } from "../src/server/invoices";
import { createJobFromEstimate, getJob } from "../src/server/jobs";
import { loadFieldPhoto } from "../src/server/field";
import { addDateKey, todayKey } from "../src/lib/dates";

const tag = `tenant-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, companyId: string, name: string): Viewer {
  return { userId, role: "ADMIN", companyId, name, email: `${name}@${tag}.test` };
}

let adminA: Viewer;
let adminB: Viewer;
let clientId = "";
let estimateId = "";
let jobId = "";
let invoiceId = "";
let photoId = "";

before(async () => {
  const passwordHash = await hash("Tenant-test-1", 4);
  for (const label of ["a", "b"] as const) {
    const company = await prisma.company.create({
      data: { name: `Tenant ${label} ${tag}`, slug: `tenant-${label}-${tag}`, email: `${label}-${tag}@test.local` },
    });
    companyIds.push(company.id);
    const user = await prisma.user.create({
      data: { email: `admin-${label}-${tag}@test.local`, name: `Admin ${label}`, role: "ADMIN", companyId: company.id, passwordHash },
    });
    if (label === "a") adminA = viewer(user.id, company.id, "Admin A");
    else adminB = viewer(user.id, company.id, "Admin B");
  }
  const client = await saveClient(adminA, { name: "Tenant Client", email: `client-${tag}@test.local` });
  assert.ok(client);
  clientId = client.id;
  const estimate = await saveEstimate(adminA, {
    clientId,
    title: "Private quote",
    issueDate: todayKey(),
    expiryDate: addDateKey(todayKey(), 14),
    taxPercent: 0,
    discountType: "NONE",
    lines: [{ description: "Labor", quantity: 1, unitPriceCents: 1000, taxable: false }],
  });
  assert.ok(estimate);
  estimateId = estimate.id;
  const job = await createJobFromEstimate(adminA, estimate.id);
  jobId = job.id;
  const invoice = await createInvoiceFromJob(adminA, job.id);
  assert.ok(invoice);
  invoiceId = invoice.id;
  const photo = await prisma.fieldPhoto.create({
    data: {
      companyId: adminA.companyId!,
      jobId,
      uploadedById: adminA.userId,
      storageKey: `${adminA.companyId}/missing.jpg`,
      mimeType: "image/jpeg",
    },
  });
  photoId = photo.id;
});

after(async () => {
  await prisma.fieldPhoto.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.invoiceLine.deleteMany({ where: { invoice: { companyId: { in: companyIds } } } });
  await prisma.invoice.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.jobLine.deleteMany({ where: { job: { companyId: { in: companyIds } } } });
  await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.estimateLine.deleteMany({ where: { estimate: { companyId: { in: companyIds } } } });
  await prisma.estimate.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
});

describe("tenant isolation", () => {
  it("hides another company's client, quote, job, invoice, and photo", async () => {
    assert.equal(await getClient(adminB, clientId), null);
    assert.equal(await getEstimate(adminB, estimateId), null);
    assert.equal(await getJob(adminB, jobId), null);
    assert.equal(await getInvoice(adminB, invoiceId), null);
    await assert.rejects(() => loadFieldPhoto(adminB, photoId));
  });
});
