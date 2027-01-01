import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { unzipSync } from "fflate";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import { AuthError, type Viewer } from "../src/lib/guards";
import { todayKey } from "../src/lib/dates";
import { saveClient } from "../src/server/clients";
import { createJob } from "../src/server/jobs";
import { saveRequest } from "../src/server/requests";
import { createVisit, scheduleRequest } from "../src/server/schedule";
import {
  addFieldNote,
  buildPhotoZip,
  checkIn,
  checkOut,
  loadFieldPhoto,
  saveFieldPhoto,
} from "../src/server/field";

const tag = `field-${Date.now()}`;
const companyIds: string[] = [];
const here = { lat: 30.2672, lng: -97.7431, accuracy: 8, capturedAt: new Date().toISOString() };

function viewer(userId: string, role: Viewer["role"], companyId: string | null, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

function photo(name: string) {
  return new File([Buffer.from(`photo-${name}`)], name, { type: "image/jpeg" });
}

let adminA: Viewer;
let adminB: Viewer;
let techA: Viewer;
let jobId = "";
let requestId = "";
let otherJobId = "";

before(async () => {
  const passwordHash = await hash("field-test", 4);
  const companyA = await prisma.company.create({
    data: { name: `Field Alpha ${tag}`, slug: `field-alpha-${tag}`, email: `a@${tag}.test`, plan: "GROWTH", subscriptionStatus: "ACTIVE" },
  });
  const companyB = await prisma.company.create({
    data: { name: `Field Beta ${tag}`, slug: `field-beta-${tag}`, email: `b@${tag}.test`, plan: "STARTER", subscriptionStatus: "ACTIVE" },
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
  const client = await saveClient(adminA, { name: "Field Client", email: "", phone: "", notes: "" });
  assert.ok(client);
  const job = await createJob(adminA, { clientId: client.id, title: "Field job" });
  jobId = job.id;
  await createVisit(adminA, { jobId, technicianId: techA.userId, date: todayKey(), start: "09:00", end: "11:00" });
  const request = await saveRequest(adminA, { clientId: client.id, title: "Field request" });
  assert.ok(request);
  requestId = request.id;
  await scheduleRequest(adminA, { requestId, technicianId: techA.userId, date: todayKey(), start: "13:00", end: "14:00" });
  const other = await createJob(adminA, { clientId: client.id, title: "Not Theo's job" });
  otherJobId = other.id;
});

after(async () => {
  await prisma.fieldPhoto.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.fieldNote.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.fieldCheckInAudit.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.fieldCheckIn.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.notification.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.visit.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.request.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("field check-in and photos", () => {
  it("checks in, adds notes and photos, and checks out on a job and a request", async () => {
    await checkIn(techA, { jobId }, "At the front door", photo("front.jpg"), here);
    await addFieldNote(techA, { jobId }, "Replaced the closer.");
    await saveFieldPhoto(techA, { jobId }, photo("progress.jpg"), "PROGRESS", "Closer installed");
    const jobOut = await checkOut(techA, { jobId }, "Done for today", photo("after.jpg"), "COMPLETED", here);
    assert.ok(jobOut.checkOutAt);

    await checkIn(techA, { requestId }, "Arrived", photo("request-front.jpg"), here);
    await addFieldNote(techA, { requestId }, "Gate sticks.");
    await saveFieldPhoto(techA, { requestId }, photo("request-work.jpg"), "PROGRESS", "Hinge");
    const requestOut = await checkOut(techA, { requestId }, "Left a note", photo("request-after.jpg"), "COMPLETED", here);
    assert.ok(requestOut.checkOutAt);

    const jobPhotos = await prisma.fieldPhoto.count({ where: { jobId } });
    const requestPhotos = await prisma.fieldPhoto.count({ where: { requestId } });
    assert.equal(jobPhotos, 3);
    assert.equal(requestPhotos, 3);
    assert.equal(await prisma.fieldNote.count({ where: { jobId } }), 1);
  });

  it("downloads one photo and a zip of every photo", async () => {
    const first = await prisma.fieldPhoto.findFirstOrThrow({ where: { jobId }, orderBy: { createdAt: "asc" } });
    const loaded = await loadFieldPhoto(adminA, first.id);
    assert.equal(loaded.photo.id, first.id);

    const zip = await buildPhotoZip(adminA, { jobId });
    const files = unzipSync(zip.bytes);
    const names = Object.keys(files).sort();
    assert.equal(names.length, 3);
    assert.ok(names.some((name) => name.startsWith("checkin-front-of-house-")));
    assert.ok(names.some((name) => name.startsWith("work-")));
    assert.ok(names.some((name) => name.startsWith("checkout-")));
    assert.equal(Buffer.from(files[names[0]]).length > 0, true);
  });

  it("blocks another company and an unassigned technician", async () => {
    const photoRow = await prisma.fieldPhoto.findFirstOrThrow({ where: { jobId } });
    await assert.rejects(() => loadFieldPhoto(adminB, photoRow.id), (error: unknown) => error instanceof AuthError);
    await assert.rejects(() => buildPhotoZip(adminB, { jobId }), (error: unknown) => error instanceof AuthError);
    await assert.rejects(() => checkIn(adminB, { jobId }, "nope", null, here), (error: unknown) => error instanceof AuthError);
    await assert.rejects(() => checkIn(techA, { jobId: otherJobId }, "nope", null, here), (error: unknown) => error instanceof AuthError);
    const own = await loadFieldPhoto(techA, photoRow.id);
    assert.equal(own.photo.jobId, jobId);
    const otherPhoto = await saveFieldPhoto(adminA, { jobId: otherJobId }, photo("other.jpg"), "OTHER", "");
    await assert.rejects(() => loadFieldPhoto(techA, otherPhoto.id), (error: unknown) => error instanceof AuthError);
  });
});
