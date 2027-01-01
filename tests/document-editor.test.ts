import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { saveClient } from "../src/server/clients";
import { saveEstimate } from "../src/server/estimates";
import { createJob } from "../src/server/jobs";
import { renderPdf } from "../src/lib/pdf";

const tag = `editor-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

let admin: Viewer;
let clientId = "";

before(async () => {
  const passwordHash = await hash("editor-test", 4);
  const company = await prisma.company.create({
    data: { name: `Editor ${tag}`, slug: `editor-${tag}`, email: `office@${tag}.test`, subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(company.id);
  await prisma.user.create({
    data: { id: `${tag}-admin`, companyId: company.id, name: "Ada", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
  });
  admin = viewer(`${tag}-admin`, "ADMIN", company.id, "Ada");
  const client = await saveClient(admin, { name: "Pat Client", email: `pat@${tag}.test`, phone: "", notes: "" });
  clientId = client!.id;
});

after(async () => {
  await prisma.documentImage.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.jobLine.deleteMany({ where: { job: { companyId: { in: companyIds } } } });
  await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.estimateLine.deleteMany({ where: { estimate: { companyId: { in: companyIds } } } });
  await prisma.estimate.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("document editor", () => {
  it("stores client view, deposit, disclaimer, and job lines", async () => {
    const quote = await saveEstimate(admin, {
      clientId,
      title: "Water heater",
      issueDate: "2027-01-02",
      taxPercent: 0,
      discountType: "NONE",
      lines: [
        { description: "Labor", quantity: 1, unitPriceCents: 5000, taxable: true },
        { description: "Note", details: "Haul away the old unit.", quantity: 0, unitPriceCents: 0, taxable: false, kind: "TEXT" },
      ],
      hideQty: true,
      depositType: "PERCENT",
      depositPercent: 50,
      terms: "This quote is valid for 30 days from the date issued. After that period, prices and availability may be subject to change.",
      applyDisclaimer: true,
    });
    assert.equal(quote?.hideQty, true);
    assert.equal(quote?.depositType, "PERCENT");
    const company = await prisma.company.findUnique({ where: { id: admin.companyId! } });
    assert.match(company?.estimateDisclaimer ?? "", /30 days/);
    const job = await createJob(admin, {
      clientId,
      title: "Water heater job",
      lines: [{ description: "Labor", quantity: 1, unitPriceCents: 5000, taxable: true }],
    });
    const lines = await prisma.jobLine.findMany({ where: { jobId: job.id } });
    assert.equal(lines.length, 1);
    const pdf = await renderPdf({
      brandColor: "#9a3412",
      companyName: "Editor Co",
      companyLines: ["Austin"],
      docType: "ESTIMATE",
      number: "1",
      status: "Draft",
      title: "Water heater",
      billTo: ["Pat"],
      site: ["Austin"],
      meta: [],
      lines: [{ description: "Labor", quantity: "1", rate: "$50.00", amount: "$50.00" }],
      totals: [{ label: "Total", value: "$50.00", emphasis: true }],
      notes: "",
      terms: "",
      hideQty: true,
    });
    assert.ok(pdf.length > 100);
  });
});
