import { prisma } from "@/lib/db";
import { deliverEmail, escapeHtml } from "@/lib/mail";
import { parseNotificationPrefs, type NotificationEvent } from "@/lib/notification-prefs";
import { sendPush } from "@/lib/push";
import type { Viewer } from "@/lib/guards";
import { AuthError } from "@/lib/guards";

const QUOTE_EVENTS = new Set<NotificationEvent>(["quoteViewed", "quoteApproved", "quoteDeclined", "quoteChanges", "quoteNeeded"]);
const OFFICE_EVENTS = new Set<NotificationEvent>(["returnTripNeeded", "quoteNeeded", "requestReceived"]);

export async function officeRecipients(companyId: string, creatorId?: string | null) {
  const users = await prisma.user.findMany({
    where: {
      companyId,
      active: true,
      OR: [{ role: { in: ["ADMIN", "MANAGER"] } }, ...(creatorId ? [{ id: creatorId }] : [])],
    },
  });
  return users.filter((user) => user.role !== "TECHNICIAN");
}

export async function notifyUsers(input: {
  companyId: string;
  userIds: string[];
  event: NotificationEvent;
  title: string;
  body: string;
  href?: string | null;
}) {
  const users = await prisma.user.findMany({
    where: { id: { in: input.userIds }, companyId: input.companyId, active: true },
  });
  for (const user of users) {
    if (user.role === "TECHNICIAN" && (QUOTE_EVENTS.has(input.event) || OFFICE_EVENTS.has(input.event))) continue;
    const prefs = parseNotificationPrefs(user.notificationPrefs, user.role)[input.event];
    if (prefs.inApp) {
      await prisma.notification.create({
        data: {
          companyId: input.companyId,
          userId: user.id,
          event: input.event,
          title: input.title,
          body: input.body,
          href: input.href ?? null,
        },
      });
    }
    if (prefs.email && user.email) {
      await deliverEmail({
        to: user.email,
        subject: input.title,
        text: input.body,
        html: `<p>${escapeHtml(input.body)}</p>`,
        fromName: "Worqtra",
      }).catch(() => null);
    }
    if (prefs.push) await sendPush(user.id, { title: input.title, body: input.body, href: input.href });
  }
}

export async function recordClientQuoteView(estimateId: string) {
  const estimate = await prisma.estimate.findUnique({
    where: { id: estimateId },
    include: { client: true },
  });
  if (!estimate) return;
  const firstView = estimate.viewCount === 0;
  await prisma.estimate.update({
    where: { id: estimate.id },
    data: { viewCount: { increment: 1 }, lastViewedAt: new Date() },
  });
  if (!firstView) return;
  const recipients = await officeRecipients(estimate.companyId, estimate.createdById);
  await notifyUsers({
    companyId: estimate.companyId,
    userIds: recipients.map((user) => user.id),
    event: "quoteViewed",
    title: `Quote ${estimate.number} opened`,
    body: `${estimate.client.name} opened ${estimate.title}.`,
    href: `/estimates/${estimate.id}`,
  });
}

export async function notifyQuoteDecision(estimateId: string, event: "quoteApproved" | "quoteDeclined" | "quoteChanges") {
  const estimate = await prisma.estimate.findUnique({
    where: { id: estimateId },
    include: { client: true },
  });
  if (!estimate) return;
  const recipients = await officeRecipients(estimate.companyId, estimate.createdById);
  const verb = event === "quoteApproved" ? "approved" : event === "quoteDeclined" ? "declined" : "requested changes on";
  const latest = event === "quoteChanges"
    ? await prisma.quoteMessage.findFirst({
        where: { estimateId, authorRole: "CLIENT" },
        orderBy: { createdAt: "desc" },
      })
    : null;
  await notifyUsers({
    companyId: estimate.companyId,
    userIds: recipients.map((user) => user.id),
    event,
    title: `Quote ${estimate.number} ${verb}`,
    body: latest?.body
      ? `${estimate.client.name} ${verb} ${estimate.title}: ${latest.body}`
      : `${estimate.client.name} ${verb} ${estimate.title}.`,
    href: `/estimates/${estimate.id}`,
  });
}

export async function listNotifications(viewer: Viewer) {
  return prisma.notification.findMany({
    where: { userId: viewer.userId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}

export async function unreadNotificationCount(userId: string) {
  return prisma.notification.count({ where: { userId, readAt: null } });
}

export async function markNotificationsRead(viewer: Viewer, id?: string) {
  await prisma.notification.updateMany({
    where: { userId: viewer.userId, readAt: null, ...(id ? { id } : {}) },
    data: { readAt: new Date() },
  });
}

export async function saveNotificationPrefs(viewer: Viewer, prefs: unknown) {
  await prisma.user.update({
    where: { id: viewer.userId },
    data: { notificationPrefs: parseNotificationPrefs(prefs, viewer.role) },
  });
}

export async function savePushSubscription(viewer: Viewer, input: { endpoint?: string; p256dh?: string; auth?: string }) {
  if (!input.endpoint || !input.p256dh || !input.auth) throw new AuthError("That notification subscription is incomplete.");
  await prisma.pushSubscription.upsert({
    where: { endpoint: input.endpoint },
    update: { userId: viewer.userId, p256dh: input.p256dh, auth: input.auth },
    create: { userId: viewer.userId, endpoint: input.endpoint, p256dh: input.p256dh, auth: input.auth },
  });
}
