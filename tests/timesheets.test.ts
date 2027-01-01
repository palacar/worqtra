import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import { ForbiddenError, type Viewer } from "../src/lib/guards";
import { SESSION_COOKIE, signSession } from "../src/lib/jwt";
import { clockIn, clockOut, deleteTimeEntry, updateTimeEntry } from "../src/server/time";
import { sunSatRange, sundayKey } from "../src/lib/dates";
import { summarizePeople, timesheetCsv } from "../src/lib/timesheet-hours";
import { saveClient } from "../src/server/clients";
import { createJob } from "../src/server/jobs";

const tag = `time-${Date.now()}`;
const companyIds: string[] = [];
const here = { lat: 30.2672, lng: -97.7431, accuracy: 8, capturedAt: new Date().toISOString() };

function viewer(user: { id: string; name: string; email: string; role: Viewer["role"]; companyId: string | null; canEditTimesheets?: boolean }): Viewer {
  return { userId: user.id, role: user.role, companyId: user.companyId, name: user.name, email: user.email, canEditTimesheets: user.canEditTimesheets };
}

let admin: Viewer;
let manager: Viewer;
let permitted: Viewer;
let tech: Viewer;
let entryId = "";

before(async () => {
  const passwordHash = await hash("time-pass", 4);
  const company = await prisma.company.create({
    data: { name: `Time ${tag}`, slug: `time-${tag}`, email: `office@${tag}.test`, subscriptionStatus: "ACTIVE", requireClockLocation: true },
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
  const client = await saveClient(admin, { name: "Time Client", email: "", phone: "", notes: "" });
  assert.ok(client);
  await createJob(admin, { clientId: client.id, title: "Time job" });
});

after(async () => {
  await prisma.timeEntryAudit.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.timeEntry.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("timesheet permissions and GPS", () => {
  it("uses Sunday through Saturday weeks and splits overtime over 40 hours", () => {
    assert.equal(sundayKey("2027-01-01"), "2026-12-27");
    assert.deepEqual(sunSatRange("2027-01-01"), { from: "2026-12-27", to: "2027-01-02" });
    const summary = summarizePeople(
      [
        { userId: "a", userName: "Ada", clockIn: new Date("2026-12-28T14:00:00Z"), clockOut: new Date("2026-12-28T22:00:00Z") },
        { userId: "a", userName: "Ada", clockIn: new Date("2026-12-29T14:00:00Z"), clockOut: new Date("2026-12-31T08:00:00Z") },
      ],
      "America/Chicago",
    );
    assert.equal(summary[0]?.hours, 50);
    assert.equal(summary[0]?.regular, 40);
    assert.equal(summary[0]?.overtime, 10);
  });

  it("rejects a punch without location when the company requires it, and ignores a client timestamp", async () => {
    await assert.rejects(() => clockIn(tech, null), /Location is required/);
    const before = Date.now();
    const entry = await clockIn(tech, null, here);
    assert.ok(entry.clockIn.getTime() >= before - 1000);
    assert.equal(entry.clockInLat, here.lat);
    await clockOut(tech, "Done", here);
    entryId = entry.id;
  });

  it("lets an admin edit and records an audit row, and blocks technicians and unpermitted managers", async () => {
    await assert.rejects(() => updateTimeEntry(tech, entryId, { notes: "nope" }), (error: unknown) => error instanceof ForbiddenError);
    await assert.rejects(() => deleteTimeEntry(manager, entryId), (error: unknown) => error instanceof ForbiddenError);
    const updated = await updateTimeEntry(admin, entryId, { notes: "Corrected", reason: "Forgot the note" });
    assert.equal(updated.notes, "Corrected");
    const audit = await prisma.timeEntryAudit.findFirst({ where: { timeEntryId: entryId, action: "EDIT" } });
    assert.equal(audit?.actorUserId, admin.userId);
    assert.equal(audit?.reason, "Forgot the note");
    const permittedEdit = await updateTimeEntry(permitted, entryId, { notes: "Manager fix" });
    assert.equal(permittedEdit.notes, "Manager fix");
  });

  it("returns 403 when a technician tries to edit or delete over HTTP", async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: tech.userId } });
    const token = await signSession(user.id, user.role, user.sessionEpoch);
    const headers = { "content-type": "application/json", cookie: `${SESSION_COOKIE}=${token}` };
    const edited = await fetch(`http://127.0.0.1:43123/api/time/${entryId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ notes: "hack", clockIn: new Date().toISOString() }),
    });
    const deleted = await fetch(`http://127.0.0.1:43123/api/time/${entryId}`, {
      method: "DELETE",
      headers,
      body: JSON.stringify({ reason: "hack" }),
    });
    assert.equal(edited.status, 403);
    assert.equal(deleted.status, 403);
    const page = await fetch("http://127.0.0.1:43123/timesheets", { headers: { cookie: `${SESSION_COOKIE}=${token}` } });
    const html = await page.text();
    assert.equal(page.status, 200);
    assert.match(html, /My hours/);
    assert.match(html, /Selected range/);
    assert.doesNotMatch(html, />Delete</);
    assert.doesNotMatch(html, />Save</);
    const stillThere = await prisma.timeEntry.findUnique({ where: { id: entryId } });
    assert.ok(stillThere);
    assert.notEqual(stillThere?.notes, "hack");
  });

  it("clocks a general shift with no job and counts those hours without a job distance", async () => {
    const entry = await clockIn(tech, null, here);
    assert.equal(entry.jobId, null);
    const closed = await clockOut(tech, "General", here);
    assert.equal(closed.jobId, null);
    assert.ok(closed.clockOut);
    const csv = timesheetCsv([
      {
        userName: "Ty",
        clockIn: closed.clockIn,
        clockOut: closed.clockOut,
        jobLabel: "General shift",
        status: closed.status,
        notes: closed.notes,
      },
    ]);
    assert.match(csv, /General shift/);
    const summary = summarizePeople(
      [{ userId: tech.userId, userName: "Ty", clockIn: closed.clockIn, clockOut: closed.clockOut }],
      "America/Chicago",
    );
    assert.ok((summary[0]?.hours ?? 0) > 0);
    await assert.rejects(() => updateTimeEntry(tech, closed.id, { jobId: null, notes: "nope" }), (error: unknown) => error instanceof ForbiddenError);
  });

  it("stores location unavailable when an admin turns the requirement off", async () => {
    await prisma.company.update({ where: { id: admin.companyId! }, data: { requireClockLocation: false } });
    const entry = await clockIn(admin, null, { unavailableReason: "Permission denied" });
    assert.equal(entry.clockInLocationUnavailable, true);
    assert.equal(entry.clockInLocationReason, "Permission denied");
    await clockOut(admin, "", here);
  });
});
