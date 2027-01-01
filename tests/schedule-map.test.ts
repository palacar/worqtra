import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import type { Viewer } from "../src/lib/guards";
import { todayKey } from "../src/lib/dates";
import { numberScheduleVisits } from "../src/lib/schedule-map";
import { addProperty, saveClient, updateProperty } from "../src/server/clients";
import { createJob } from "../src/server/jobs";
import { rememberPropertyLocation, setGeocodeTransport } from "../src/server/geocode";
import { createVisit } from "../src/server/schedule";
import { listScheduleMap } from "../src/server/schedule-map";

const tag = `map-${Date.now()}`;
const companyIds: string[] = [];

function viewer(userId: string, role: Viewer["role"], companyId: string, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

let admin: Viewer;
let techA: Viewer;
let techB: Viewer;
let clientId = "";
let lookups = 0;

before(async () => {
  const passwordHash = await hash("map-test", 4);
  const company = await prisma.company.create({
    data: { name: `Map Co ${tag}`, slug: `map-co-${tag}`, email: `map@${tag}.test`, plan: "GROWTH", subscriptionStatus: "ACTIVE" },
  });
  companyIds.push(company.id);
  await prisma.user.createMany({
    data: [
      { id: `${tag}-admin`, companyId: company.id, name: "Ada Admin", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
      { id: `${tag}-tech-a`, companyId: company.id, name: "Theo Tech", email: `theo@${tag}.test`, passwordHash, role: "TECHNICIAN", color: "#0f172a" },
      { id: `${tag}-tech-b`, companyId: company.id, name: "Bea Tech", email: `bea@${tag}.test`, passwordHash, role: "TECHNICIAN", color: "#9a3412" },
    ],
  });
  admin = viewer(`${tag}-admin`, "ADMIN", company.id, "Ada");
  techA = viewer(`${tag}-tech-a`, "TECHNICIAN", company.id, "Theo");
  techB = viewer(`${tag}-tech-b`, "TECHNICIAN", company.id, "Bea");
  const client = await saveClient(admin, { name: "Map Client", email: "", phone: "", notes: "" });
  assert.ok(client);
  clientId = client.id;
  setGeocodeTransport(async (query) => {
    lookups += 1;
    if (query.includes("Nowhere")) return null;
    return { lat: 30.27, lng: -97.74 };
  });
});

after(async () => {
  setGeocodeTransport(null);
  await prisma.visit.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.property.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

describe("schedule map", () => {
  it("numbers visits in scheduled time order, and per technician when filtered", () => {
    const visits = [
      { id: "b", startsAt: "2027-01-01T16:00:00.000Z", technicianId: "tech-b" },
      { id: "a", startsAt: "2027-01-01T14:00:00.000Z", technicianId: "tech-a" },
      { id: "c", startsAt: "2027-01-01T18:00:00.000Z", technicianId: "tech-a" },
    ];
    assert.deepEqual(
      numberScheduleVisits(visits, false).map((visit) => [visit.id, visit.number]),
      [
        ["a", 1],
        ["b", 2],
        ["c", 3],
      ],
    );
    assert.deepEqual(
      numberScheduleVisits(
        visits.filter((visit) => visit.technicianId === "tech-a"),
        true,
      ).map((visit) => [visit.id, visit.number]),
      [
        ["a", 1],
        ["c", 2],
      ],
    );
  });

  it("shows a technician only their own visits", async () => {
    const property = await addProperty(admin, clientId, {
      line1: "100 Congress Ave",
      city: "Austin",
      state: "TX",
      postalCode: "78701",
    });
    assert.ok(property);
    const jobA = await createJob(admin, { clientId, propertyId: property.id, title: "Theo stop" });
    const jobB = await createJob(admin, { clientId, propertyId: property.id, title: "Bea stop" });
    const date = todayKey();
    await createVisit(admin, { jobId: jobB.id, technicianId: techB.userId, date, start: "09:00", end: "10:00" });
    await createVisit(admin, { jobId: jobA.id, technicianId: techA.userId, date, start: "11:00", end: "12:00" });

    const office = await listScheduleMap(admin, date);
    assert.deepEqual(
      office.stops.map((stop) => stop.title),
      ["Bea stop", "Theo stop"],
    );
    assert.deepEqual(
      office.stops.map((stop) => stop.number),
      [1, 2],
    );
    assert.equal(office.stops.some((stop) => "totalCents" in stop || "amount" in stop), false);

    const mine = await listScheduleMap(techA, date, techB.userId);
    assert.deepEqual(
      mine.stops.map((stop) => stop.title),
      ["Theo stop"],
    );
    assert.equal(mine.stops[0]?.number, 1);
    assert.equal(mine.stops.every((stop) => stop.technicianNames.includes("Theo Tech")), true);
  });

  it("geocodes a property once and reuses the cached coordinates", async () => {
    const property = await addProperty(admin, clientId, {
      line1: "200 Congress Ave",
      city: "Austin",
      state: "TX",
      postalCode: "78701",
    });
    assert.ok(property);
    lookups = 0;
    const first = await rememberPropertyLocation(property.id);
    const second = await rememberPropertyLocation(property.id);
    assert.deepEqual(first, { lat: 30.27, lng: -97.74 });
    assert.deepEqual(second, first);
    assert.equal(lookups, 0);
    const cached = await prisma.property.findUnique({ where: { id: property.id } });
    assert.equal(cached?.geocodeStatus, "OK");
    assert.equal(cached?.latitude, 30.27);

    lookups = 0;
    await updateProperty(admin, property.id, {
      line1: "300 Congress Ave",
      city: "Austin",
      state: "TX",
      postalCode: "78701",
    });
    await rememberPropertyLocation(property.id);
    assert.equal(lookups, 1);
  });
});
