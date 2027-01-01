import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import { AuthError, ForbiddenError, type Viewer } from "../src/lib/guards";
import { SESSION_COOKIE, signSession } from "../src/lib/jwt";
import { todayKey } from "../src/lib/dates";
import { messages } from "../src/lib/i18n";
import { summarizeJobTime } from "../src/lib/job-time";
import { saveClient } from "../src/server/clients";
import { createJob } from "../src/server/jobs";
import { createVisit } from "../src/server/schedule";
import { clockIn, clockOut } from "../src/server/time";
import { checkIn, checkOut, deleteFieldCheckIn, updateFieldCheckIn } from "../src/server/field";
import { listJobTime } from "../src/server/job-time";

const tag = `jobtime-${Date.now()}`;
const companyIds: string[] = [];
const here = { lat: 30.2672, lng: -97.7431, accuracy: 8, capturedAt: new Date().toISOString() };

function visible(html: string) {
  return html.replace(/<script[\s\S]*?<\/script>/g, "");
}

function viewer(user: { id: string; name: string; email: string; role: Viewer["role"]; companyId: string | null; canEditTimesheets?: boolean }): Viewer {
  return { userId: user.id, role: user.role, companyId: user.companyId, name: user.name, email: user.email, canEditTimesheets: user.canEditTimesheets };
}

let admin: Viewer;
let manager: Viewer;
let permitted: Viewer;
let tech: Viewer;
let jobId = "";
let secondJobId = "";
let clientId = "";

before(async () => {
  const passwordHash = await hash("jobtime-pass", 4);
  const company = await prisma.company.create({
    data: {
      name: `Job Time ${tag}`,
      slug: `jobtime-${tag}`,
      email: `office@${tag}.test`,
      subscriptionStatus: "ACTIVE",
      requireClockLocation: true,
      requireClockInBeforeJobCheckIn: false,
    },
  });
  companyIds.push(company.id);
  const adminUser = await prisma.user.create({ data: { companyId: company.id, name: "Ada", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" } });
  const managerUser = await prisma.user.create({ data: { companyId: company.id, name: "Mo", email: `mo@${tag}.test`, passwordHash, role: "MANAGER" } });
  const permittedUser = await prisma.user.create({
    data: { companyId: company.id, name: "Pat", email: `pat@${tag}.test`, passwordHash, role: "MANAGER", canEditTimesheets: true },
  });
  const techUser = await prisma.user.create({ data: { companyId: company.id, name: "Ty", email: `ty@${tag}.test`, passwordHash, role: "TECHNICIAN" } });
  admin = viewer(adminUser);
  manager = viewer(managerUser);
  permitted = viewer({ ...permittedUser, canEditTimesheets: true });
  tech = viewer(techUser);
  const client = await saveClient(admin, { name: "Job Time Client", email: "", phone: "", notes: "" });
  assert.ok(client);
  clientId = client.id;
  const job = await createJob(admin, { clientId: client.id, title: "Front door" });
  jobId = job.id;
  await createVisit(admin, { jobId, technicianId: tech.userId, date: todayKey(), start: "09:00", end: "11:00" });
  const second = await createJob(admin, { clientId: client.id, title: "Back door" });
  secondJobId = second.id;
  await createVisit(admin, { jobId: secondJobId, technicianId: tech.userId, date: todayKey(), start: "13:00", end: "15:00" });
});

after(async () => {
  await prisma.notification.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.fieldPhoto.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.fieldCheckInAudit.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.fieldCheckIn.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.timeEntry.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.visit.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("general shift clock and job check-in", () => {
  it("keeps Spanish outcome and clock-in gate strings", () => {
    assert.equal(messages("es").outcomeCompleted, "Completado");
    assert.equal(messages("es").outcomeReturnTrip, "Se necesita otra visita");
    assert.equal(messages("es").outcomeQuoteNeeded, "Se necesita cotización");
    assert.equal(messages("es").clockInRequired, "Marca entrada en el turno general antes de registrar llegada a este trabajo.");
    assert.equal(messages("es").clockInNow, "Marcar entrada ahora");
  });

  it("always clocks a general shift even if a job id is posted", async () => {
    const entry = await clockIn(tech, jobId, here);
    assert.equal(entry.jobId, null);
    await clockOut(tech, "General", here);
  });

  it("lets a technician check in without a general shift when the setting is off", async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: tech.userId } });
    const token = await signSession(user.id, user.role, user.sessionEpoch);
    const page = await fetch(`http://127.0.0.1:43123/jobs/${jobId}`, { headers: { cookie: `${SESSION_COOKIE}=${token}` } });
    const html = visible(await page.text());
    assert.equal(page.status, 200);
    assert.doesNotMatch(html, /not clocked into General shift/);
    assert.doesNotMatch(html, /Clock in now/);
    assert.match(html, /Check in/);
    const entry = await checkIn(tech, { jobId }, "On site", null, here);
    assert.equal(entry.checkInLat, here.lat);
    await assert.rejects(() => checkIn(tech, { jobId: secondJobId }, "Nope", null, here), /already checked into another job/);
    const closed = await checkOut(tech, { jobId }, "Need a quote", null, "QUOTE_NEEDED", here);
    assert.equal(closed.outcome, "QUOTE_NEEDED");
    const job = await prisma.job.findUniqueOrThrow({ where: { id: jobId } });
    assert.equal(job.lastFieldOutcome, "QUOTE_NEEDED");
    assert.equal(await prisma.request.count({ where: { companyId: admin.companyId!, clientId } }), 0);
    assert.equal(await prisma.estimate.count({ where: { companyId: admin.companyId!, clientId } }), 0);
    const notice = await prisma.notification.findFirst({ where: { userId: admin.userId, event: "quoteNeeded" } });
    assert.ok(notice);
    assert.match(notice?.body ?? "", /Job Time Client/);
    assert.match(notice?.body ?? "", /Ty/);
    assert.match(notice?.href ?? "", new RegExp(`/jobs/${jobId}`));
  });

  it("blocks job check-in until general shift when the setting is on", async () => {
    await prisma.company.update({ where: { id: admin.companyId! }, data: { requireClockInBeforeJobCheckIn: true } });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: tech.userId } });
    const token = await signSession(user.id, user.role, user.sessionEpoch);
    const page = await fetch(`http://127.0.0.1:43123/jobs/${secondJobId}`, { headers: { cookie: `${SESSION_COOKIE}=${token}` } });
    const html = visible(await page.text());
    assert.equal(page.status, 200);
    assert.match(html, /Clock in to General shift before checking into this job/);
    assert.match(html, /Clock in now/);
    await assert.rejects(() => checkIn(tech, { jobId: secondJobId }, "Too soon", null, here), /Clock in to General shift/);
    await clockIn(tech, null, here);
    const entry = await checkIn(tech, { jobId: secondJobId }, "Clocked in first", null, here);
    assert.ok(entry.id);
    await checkOut(tech, { jobId: secondJobId }, "Come back", null, "RETURN_TRIP_NEEDED", here);
    const job = await prisma.job.findUniqueOrThrow({ where: { id: secondJobId } });
    assert.equal(job.returnTripNeeded, true);
    assert.equal(job.lastFieldOutcome, "RETURN_TRIP_NEEDED");
    const notice = await prisma.notification.findFirst({ where: { userId: admin.userId, event: "returnTripNeeded" } });
    assert.ok(notice);
    await clockOut(tech, "Done", here);
    await prisma.company.update({ where: { id: admin.companyId! }, data: { requireClockInBeforeJobCheckIn: false } });
  });

  it("marks the visit and last job complete", async () => {
    await checkIn(tech, { jobId }, "Back", null, here);
    await checkOut(tech, { jobId }, "Finished", null, "COMPLETED", here);
    const visit = await prisma.visit.findFirstOrThrow({ where: { jobId } });
    assert.equal(visit.status, "COMPLETED");
    const job = await prisma.job.findUniqueOrThrow({ where: { id: jobId } });
    assert.equal(job.status, "COMPLETED");
  });

  it("sums job time separately and lets only editors change check-ins", async () => {
    const rows = await listJobTime(admin, "2020-01-01", "2099-01-01");
    const summary = summarizeJobTime(rows);
    assert.ok(summary.total > 0);
    assert.ok(summary.jobs.length >= 1);
    assert.ok(summary.people.some((person) => person.userId === tech.userId));
    const entry = await prisma.fieldCheckIn.findFirstOrThrow({ where: { jobId, userId: tech.userId }, orderBy: { checkInAt: "desc" } });
    await assert.rejects(() => updateFieldCheckIn(tech, entry.id, { checkOutNote: "hack" }), (error: unknown) => error instanceof ForbiddenError);
    await assert.rejects(() => deleteFieldCheckIn(manager, entry.id), (error: unknown) => error instanceof ForbiddenError);
    const updated = await updateFieldCheckIn(admin, entry.id, { checkOutNote: "Office note", reason: "Clarify" });
    assert.equal(updated.checkOutNote, "Office note");
    const audit = await prisma.fieldCheckInAudit.findFirst({ where: { fieldCheckInId: entry.id, action: "EDIT" } });
    assert.equal(audit?.actorUserId, admin.userId);
    const permittedEdit = await updateFieldCheckIn(permitted, entry.id, { checkOutNote: "Manager note" });
    assert.equal(permittedEdit.checkOutNote, "Manager note");
  });

  it("returns 403 when a technician edits or deletes a check-in over HTTP", async () => {
    const entry = await prisma.fieldCheckIn.findFirstOrThrow({ where: { userId: tech.userId } });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: tech.userId } });
    const token = await signSession(user.id, user.role, user.sessionEpoch);
    const headers = { "content-type": "application/json", cookie: `${SESSION_COOKIE}=${token}` };
    const edited = await fetch(`http://127.0.0.1:43123/api/field/check-ins/${entry.id}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ checkOutNote: "hack" }),
    });
    const deleted = await fetch(`http://127.0.0.1:43123/api/field/check-ins/${entry.id}`, {
      method: "DELETE",
      headers,
      body: JSON.stringify({ reason: "hack" }),
    });
    assert.equal(edited.status, 403);
    assert.equal(deleted.status, 403);
    const stillThere = await prisma.fieldCheckIn.findUnique({ where: { id: entry.id } });
    assert.ok(stillThere);
    assert.notEqual(stillThere?.checkOutNote, "hack");
  });

  it("rejects a check-in without location when the company requires it", async () => {
    await assert.rejects(() => checkIn(tech, { jobId: secondJobId }, "No GPS"), (error: unknown) => error instanceof AuthError);
  });
});
