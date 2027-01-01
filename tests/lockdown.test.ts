import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import { AuthError, type Viewer } from "../src/lib/guards";
import { todayKey } from "../src/lib/dates";
import { saveClient } from "../src/server/clients";
import { createJob, getJob, listJobs } from "../src/server/jobs";
import { getRequest, saveRequest } from "../src/server/requests";
import { createVisit, scheduleRequest } from "../src/server/schedule";
import { searchWorkspace } from "../src/server/search";
import { addFieldNote, checkIn, deleteFieldNote, deleteFieldPhoto, saveFieldPhoto, updateFieldNote } from "../src/server/field";
import { clockIn, clockOut, deleteTimeEntry, listTimeEntries, updateTimeEntry } from "../src/server/time";
import { mondayKey, addDateKey } from "../src/lib/dates";

const tag = `lock-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

let admin: Viewer;
let manager: Viewer;
let tech: Viewer;
let jobId = "";
let otherJobId = "";
let requestId = "";
let otherRequestId = "";

before(async () => {
  const passwordHash = await hash("lock-test", 4);
  const company = await prisma.company.create({
    data: { name: `Lock ${tag}`, slug: `lock-${tag}`, email: `lock@${tag}.test`, plan: "GROWTH", subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(company.id);
  await prisma.user.createMany({
    data: [
      { id: `${tag}-admin`, companyId: company.id, name: "Ada", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
      { id: `${tag}-manager`, companyId: company.id, name: "Mo", email: `mo@${tag}.test`, passwordHash, role: "MANAGER" },
      { id: `${tag}-tech`, companyId: company.id, name: "Ty", email: `ty@${tag}.test`, passwordHash, role: "TECHNICIAN", hourlyCostCents: 4500 },
    ],
  });
  admin = viewer(`${tag}-admin`, "ADMIN", company.id, "Ada");
  manager = viewer(`${tag}-manager`, "MANAGER", company.id, "Mo");
  tech = viewer(`${tag}-tech`, "TECHNICIAN", company.id, "Ty");
  const client = await saveClient(admin, { name: "Lock Client", email: "", phone: "", notes: "" });
  assert.ok(client);
  const job = await createJob(admin, { clientId: client.id, title: "Assigned lock job" });
  jobId = job.id;
  await createVisit(admin, { jobId, technicianId: tech.userId, date: todayKey(), start: "09:00", end: "10:00" });
  const other = await createJob(admin, { clientId: client.id, title: "Unassigned lock job" });
  otherJobId = other.id;
  const request = await saveRequest(admin, { clientId: client.id, title: "Assigned lock request" });
  const otherRequest = await saveRequest(admin, { clientId: client.id, title: "Unassigned lock request" });
  assert.ok(request && otherRequest);
  requestId = request.id;
  otherRequestId = otherRequest.id;
  await scheduleRequest(admin, { requestId, technicianId: tech.userId, date: todayKey(), start: "11:00", end: "12:00" });
  await prisma.estimate.create({
    data: {
      companyId: company.id,
      clientId: client.id,
      number: `EST-${tag}`,
      title: "Priced estimate",
      status: "SENT",
      issueDate: new Date(),
      publicToken: `tok-${tag}`,
      subtotalCents: 321500,
      taxCents: 0,
      totalCents: 321500,
      createdById: admin.userId,
    },
  });
  await prisma.invoice.create({
    data: {
      companyId: company.id,
      clientId: client.id,
      jobId,
      number: `INV-${tag}`,
      title: "Priced invoice",
      status: "SENT",
      issueDate: new Date(),
      dueDate: new Date(),
      publicToken: `inv-${tag}`,
      subtotalCents: 321500,
      taxCents: 0,
      totalCents: 321500,
      balanceCents: 321500,
      createdById: admin.userId,
    },
  });
});

after(async () => {
  await prisma.fieldPhoto.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.fieldNote.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.fieldCheckInAudit.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.fieldCheckIn.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.timeEntryAudit.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.timeEntry.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.visit.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.invoice.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.estimate.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.request.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("technician lockdown", () => {
  it("hides pricing and financial records from technicians", async () => {
    const job = await getJob(tech, jobId);
    assert.ok(job);
    assert.equal(job.estimate, null);
    assert.equal(job.invoices.length, 0);
    const listed = await listJobs(tech);
    assert.equal(listed.every((row) => row.estimate == null && row.invoices.length === 0), true);

    const byAmount = await searchWorkspace(tech, "3215");
    assert.equal(byAmount.groups.some((group) => group.key === "estimates" || group.key === "invoices"), false);
    assert.equal(JSON.stringify(byAmount).includes("3215"), false);
    assert.equal(JSON.stringify(byAmount).includes("$"), false);

    const managerSearch = await searchWorkspace(manager, `INV-${tag}`);
    assert.equal(managerSearch.groups.some((group) => group.key === "invoices"), true);

    const start = mondayKey(todayKey());
    const entries = await listTimeEntries(tech, start, addDateKey(start, 6));
    assert.equal(entries.every((entry) => entry.user.hourlyCostCents === 0), true);
  });

  it("keeps technician notes and photos append-only", async () => {
    const note = await addFieldNote(tech, { jobId }, "Arrived and checked the panel.");
    await assert.rejects(() => updateFieldNote(tech, note.id, "Changed"), (error: unknown) => error instanceof AuthError);
    await assert.rejects(() => deleteFieldNote(tech, note.id), (error: unknown) => error instanceof AuthError);
    const photo = await saveFieldPhoto(tech, { jobId }, new File([Buffer.from("img")], "a.jpg", { type: "image/jpeg" }), "PROGRESS", "");
    await assert.rejects(() => deleteFieldPhoto(tech, photo.id), (error: unknown) => error instanceof AuthError);
    const edited = await updateFieldNote(manager, note.id, "Manager clarified the note.");
    assert.equal(edited.body, "Manager clarified the note.");
  });

  it("blocks technicians from creating work, seeing unassigned records, and editing time", async () => {
    const client = await prisma.client.findFirstOrThrow({ where: { companyId: admin.companyId! } });
    await assert.rejects(() => createJob(tech, { clientId: client.id, title: "Nope" }), (error: unknown) => error instanceof AuthError);
    await assert.rejects(() => saveRequest(tech, { clientId: client.id, title: "Nope" }), (error: unknown) => error instanceof AuthError);
    assert.equal(await getJob(tech, otherJobId), null);
    assert.equal(await getRequest(tech, otherRequestId), null);
    assert.ok(await getRequest(tech, requestId));

    await clockIn(tech, jobId, { lat: 30.2672, lng: -97.7431, accuracy: 12, capturedAt: new Date().toISOString() });
    await clockOut(tech, "Done", { lat: 30.2672, lng: -97.7431, accuracy: 10, capturedAt: new Date().toISOString() });
    const entry = await prisma.timeEntry.findFirstOrThrow({ where: { userId: tech.userId }, orderBy: { clockIn: "desc" } });
    await assert.rejects(
      () => updateTimeEntry(tech, entry.id, { notes: "edited" }),
      (error: unknown) => error instanceof AuthError,
    );
    await assert.rejects(() => deleteTimeEntry(tech, entry.id), (error: unknown) => error instanceof AuthError);
    const updated = await updateTimeEntry(admin, entry.id, { notes: "Manager adjusted" });
    assert.equal(updated.notes, "Manager adjusted");
    await checkIn(tech, { requestId }, "On site", null, { lat: 30.2672, lng: -97.7431, accuracy: 12, capturedAt: new Date().toISOString() });
  });
});
