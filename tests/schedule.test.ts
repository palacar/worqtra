import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import { AuthError, type Viewer } from "../src/lib/guards";
import { todayKey } from "../src/lib/dates";
import { saveClient } from "../src/server/clients";
import { createJob } from "../src/server/jobs";
import { saveRequest } from "../src/server/requests";
import { createVisit, removeFromCalendar, scheduleRequest } from "../src/server/schedule";

const tag = `sched-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string | null, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

let adminA: Viewer;
let adminB: Viewer;
let techA: Viewer;
let clientAId = "";
let clientBId = "";

before(async () => {
  const passwordHash = await hash("schedule-test", 4);
  const companyA = await prisma.company.create({
    data: { name: `Sched Alpha ${tag}`, slug: `sched-alpha-${tag}`, email: `a@${tag}.test`, plan: "GROWTH", subscriptionStatus: "ACTIVE" },
  });
  const companyB = await prisma.company.create({
    data: { name: `Sched Beta ${tag}`, slug: `sched-beta-${tag}`, email: `b@${tag}.test`, plan: "STARTER", subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(companyA.id, companyB.id);
  await prisma.user.createMany({
    data: [
      { id: `${tag}-admin-a`, companyId: companyA.id, name: "Ada Admin", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
      { id: `${tag}-tech-a`, companyId: companyA.id, name: "Theo Tech", email: `theo@${tag}.test`, passwordHash, role: "TECHNICIAN" },
      { id: `${tag}-admin-b`, companyId: companyB.id, name: "Bea Admin", email: `bea@${tag}.test`, passwordHash, role: "ADMIN" },
    ],
  });
  adminA = viewer(`${tag}-admin-a`, "ADMIN", companyA.id, "Ada");
  adminB = viewer(`${tag}-admin-b`, "ADMIN", companyB.id, "Bea");
  techA = viewer(`${tag}-tech-a`, "TECHNICIAN", companyA.id, "Theo");
  const clientA = await saveClient(adminA, { name: "Calendar Client", email: "", phone: "", notes: "" });
  const clientB = await saveClient(adminB, { name: "Other Company Client", email: "", phone: "", notes: "" });
  assert.ok(clientA && clientB);
  clientAId = clientA.id;
  clientBId = clientB.id;
});

after(async () => {
  await prisma.visit.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.request.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("schedule calendar", () => {
  it("creates and schedules requests and jobs, then removes only the calendar entry", async () => {
    const date = todayKey();
    const request = await saveRequest(adminA, {
      clientId: clientAId,
      title: "New calendar request",
      description: "Check the gate",
    });
    assert.ok(request);
    const requestVisit = await scheduleRequest(adminA, {
      requestId: request.id,
      technicianId: techA.userId,
      date,
      start: "09:00",
      end: "10:00",
    });
    assert.equal(requestVisit.requestId, request.id);
    assert.equal(requestVisit.jobId, null);

    const job = await createJob(adminA, { clientId: clientAId, title: "New calendar job" });
    const jobVisit = await createVisit(adminA, {
      jobId: job.id,
      technicianId: techA.userId,
      date,
      start: "11:00",
      end: "13:00",
    });
    assert.equal(jobVisit.jobId, job.id);

    const existingJob = await createJob(adminA, { clientId: clientAId, title: "Existing job" });
    const existingJobVisit = await createVisit(adminA, {
      jobId: existingJob.id,
      date,
      start: "14:00",
      end: "15:00",
    });
    assert.equal(existingJobVisit.technicianId, null);

    const existingRequest = await saveRequest(adminA, { clientId: clientAId, title: "Existing request" });
    assert.ok(existingRequest);
    const existingRequestVisit = await scheduleRequest(adminA, {
      requestId: existingRequest.id,
      date,
      start: "15:30",
      end: "16:30",
    });

    await removeFromCalendar(adminA, jobVisit.id);
    await removeFromCalendar(adminA, requestVisit.id);

    const keptJob = await prisma.job.findUnique({ where: { id: job.id } });
    const keptRequest = await prisma.request.findUnique({ where: { id: request.id } });
    assert.ok(keptJob);
    assert.equal(keptJob?.title, "New calendar job");
    assert.ok(keptRequest);
    assert.equal(keptRequest?.title, "New calendar request");
    assert.equal((await prisma.visit.findUnique({ where: { id: jobVisit.id } }))?.status, "CANCELED");
    assert.equal((await prisma.visit.findUnique({ where: { id: requestVisit.id } }))?.status, "CANCELED");
    assert.equal((await prisma.visit.findUnique({ where: { id: existingJobVisit.id } }))?.status, "SCHEDULED");
    assert.equal((await prisma.visit.findUnique({ where: { id: existingRequestVisit.id } }))?.status, "SCHEDULED");
  });

  it("blocks other companies and technicians", async () => {
    const job = await createJob(adminA, { clientId: clientAId, title: "Private job" });
    const request = await saveRequest(adminA, { clientId: clientAId, title: "Private request" });
    assert.ok(request);
    const date = todayKey();

    await assert.rejects(
      () => createVisit(adminB, { jobId: job.id, date, start: "09:00", end: "10:00" }),
      (error: unknown) => error instanceof AuthError,
    );
    await assert.rejects(
      () => scheduleRequest(adminB, { requestId: request.id, date, start: "09:00", end: "10:00" }),
      (error: unknown) => error instanceof AuthError,
    );
    await assert.rejects(
      () => createJob(adminB, { clientId: clientAId, title: "Stolen job" }),
      (error: unknown) => error instanceof AuthError,
    );
    await assert.rejects(
      () => createVisit(techA, { jobId: job.id, date, start: "09:00", end: "10:00" }),
      (error: unknown) => error instanceof AuthError,
    );

    const visit = await createVisit(adminA, { jobId: job.id, technicianId: techA.userId, date, start: "09:00", end: "10:00" });
    await assert.rejects(
      () => removeFromCalendar(techA, visit.id),
      (error: unknown) => error instanceof AuthError,
    );
    await assert.rejects(
      () => removeFromCalendar(adminB, visit.id),
      (error: unknown) => error instanceof AuthError,
    );
    assert.equal((await prisma.job.findUnique({ where: { id: job.id } }))?.id, job.id);
    assert.equal(clientBId.length > 0, true);
  });
});
