import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/db";
import { AuthError, type Viewer } from "../src/lib/guards";
import { addDateKey, todayKey } from "../src/lib/dates";
import { technicianForbiddenPath } from "../src/lib/permissions";
import { saveClient } from "../src/server/clients";
import { saveEstimate, sendEstimate } from "../src/server/estimates";
import { getPortalQuote, postPortalQuoteMessage, signPortalQuote } from "../src/server/portal";
import { shareEstimateLink } from "../src/server/quote-link";
import { createJob } from "../src/server/jobs";
import { createVisit, rescheduleVisit } from "../src/server/schedule";
import { processDueNotices } from "../src/server/appointment-notices";
import { recordClientQuoteView } from "../src/server/notifications";

const tag = `notice-${Date.now()}`;
const companyIds: string[] = [];
const signature =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function viewer(userId: string, role: Viewer["role"], companyId: string, name: string): Viewer {
  return { userId, role, companyId, name, email: `${name}@${tag}.test` };
}

let admin: Viewer;
let manager: Viewer;
let tech: Viewer;
let clientId = "";
let token = "";

before(async () => {
  const passwordHash = await hash("notice-test", 4);
  const company = await prisma.company.create({
    data: {
      name: `Notice ${tag}`,
      slug: `notice-${tag}`,
      email: `office@${tag}.test`,
      plan: "GROWTH",
      subscriptionStatus: "ACTIVE",
      reminderOffsets: [24],
    },
  });
  companyIds.push(company.id);
  await prisma.user.createMany({
    data: [
      { id: `${tag}-admin`, companyId: company.id, name: "Ada Admin", email: `ada@${tag}.test`, passwordHash, role: "ADMIN" },
      { id: `${tag}-manager`, companyId: company.id, name: "Mo Manager", email: `mo@${tag}.test`, passwordHash, role: "MANAGER" },
      { id: `${tag}-tech`, companyId: company.id, name: "Theo Tech", email: `theo@${tag}.test`, passwordHash, role: "TECHNICIAN" },
    ],
  });
  admin = viewer(`${tag}-admin`, "ADMIN", company.id, "Ada");
  manager = viewer(`${tag}-manager`, "MANAGER", company.id, "Mo");
  tech = viewer(`${tag}-tech`, "TECHNICIAN", company.id, "Theo");
  const client = await saveClient(admin, { name: "Casey Client", email: `casey@${tag}.test`, phone: "", notes: "" });
  assert.ok(client?.portalToken);
  clientId = client.id;
  token = client.portalToken;
});

after(async () => {
  await prisma.scheduledNotice.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.notification.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.visit.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.job.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.estimateLine.deleteMany({ where: { estimate: { companyId: { in: companyIds } } } });
  await prisma.estimate.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.property.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.client.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.$disconnect();
});

async function draftQuote(title: string) {
  const estimate = await saveEstimate(admin, {
    clientId,
    propertyId: null,
    title,
    issueDate: todayKey(),
    expiryDate: addDateKey(todayKey(), 14),
    taxPercent: 0,
    discountType: "NONE",
    notes: title,
    terms: "Valid for two weeks",
    internalNote: "",
    lines: [{ description: title, quantity: 1, unitPriceCents: 18000, taxable: false }],
  });
  assert.ok(estimate);
  return estimate;
}

describe("quote alerts and copy link", () => {
  it("marks a draft shared, alerts office on open, and never alerts technicians", async () => {
    const quote = await draftQuote("Porch rail");
    await assert.rejects(() => shareEstimateLink(tech, quote.id), AuthError);
    const shared = await shareEstimateLink(admin, quote.id);
    assert.match(shared.link, new RegExp(`/portal/${token}/quotes/${quote.id}$`));
    const sent = await prisma.estimate.findUnique({ where: { id: quote.id } });
    assert.equal(sent?.status, "SENT");
    const opened = await getPortalQuote(token, quote.id);
    assert.ok(opened);
    const adminNotes = await prisma.notification.findMany({ where: { userId: admin.userId, event: "quoteViewed" } });
    const managerNotes = await prisma.notification.findMany({ where: { userId: manager.userId, event: "quoteViewed" } });
    const techNotes = await prisma.notification.findMany({ where: { userId: tech.userId } });
    assert.equal(adminNotes.length, 1);
    assert.equal(managerNotes.length, 1);
    assert.equal(techNotes.length, 0);
    assert.equal(technicianForbiddenPath("/estimates"), true);
    await recordClientQuoteView(quote.id);
    const again = await prisma.notification.count({ where: { userId: admin.userId, event: "quoteViewed" } });
    assert.equal(again, 1);
  });

  it("alerts office when a client approves or requests changes", async () => {
    const quote = await draftQuote("Deck stain");
    await sendEstimate(admin, quote.id, { to: `casey@${tag}.test`, baseUrl: "http://127.0.0.1:43123", skipDelivery: true });
    await signPortalQuote(token, quote.id, { name: "Casey Client", signatureData: signature });
    const approved = await prisma.notification.findMany({ where: { userId: admin.userId, event: "quoteApproved" } });
    assert.ok(approved.length >= 1);
    const changeQuote = await draftQuote("Fence gate");
    await sendEstimate(admin, changeQuote.id, { to: `casey@${tag}.test`, baseUrl: "http://127.0.0.1:43123", skipDelivery: true });
    await postPortalQuoteMessage(token, changeQuote.id, "Please lower the latch.", true);
    const changes = await prisma.notification.findMany({ where: { userId: manager.userId, event: "quoteChanges" } });
    assert.ok(changes.length >= 1);
    const techQuoteNotes = await prisma.notification.findMany({
      where: { userId: tech.userId, event: { in: ["quoteApproved", "quoteChanges", "quoteViewed", "quoteDeclined"] } },
    });
    assert.equal(techQuoteNotes.length, 0);
  });
});

describe("technician assignment and reminders", () => {
  it("alerts the technician without prices and queues then sends a reminder", async () => {
    const job = await createJob(admin, { clientId, title: "Gutter clean", description: "Clear the gutters" });
    assert.ok(job);
    const date = addDateKey(todayKey(), 3);
    const visit = await createVisit(admin, {
      jobId: job.id,
      technicianId: tech.userId,
      date,
      start: "09:00",
      end: "11:00",
    });
    const assigned = await prisma.notification.findMany({ where: { userId: tech.userId, event: "assignment" } });
    assert.ok(assigned.length >= 1);
    assert.doesNotMatch(assigned[0]!.body, /\$|price|total/i);
    const pending = await prisma.scheduledNotice.findMany({ where: { visitId: visit.id, status: "PENDING" } });
    assert.ok(pending.length >= 1);
    await rescheduleVisit(admin, visit.id, { date: addDateKey(date, 1), start: "13:00", end: "15:00", technicianId: tech.userId });
    const rescheduled = await prisma.notification.findMany({ where: { userId: tech.userId, event: "assignment" } });
    assert.ok(rescheduled.some((item) => item.title.startsWith("Rescheduled")));
    const oldPending = await prisma.scheduledNotice.count({ where: { visitId: visit.id, status: "PENDING", sendAt: pending[0]!.sendAt } });
    assert.equal(oldPending, 0);
    await prisma.scheduledNotice.updateMany({
      where: { visitId: visit.id, status: "PENDING" },
      data: { sendAt: new Date(Date.now() - 60_000) },
    });
    const result = await processDueNotices();
    assert.ok(result.sent >= 1);
    assert.equal(typeof result.smtpConfigured, "boolean");
    const reminders = await prisma.notification.findMany({ where: { userId: tech.userId, event: "visitReminder" } });
    assert.ok(reminders.length >= 1);
    assert.doesNotMatch(reminders[0]!.body, /\$/);
  });
});
