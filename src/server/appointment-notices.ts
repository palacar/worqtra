import { prisma } from "@/lib/db";
import { deliverEmail, portalAppointmentEmail, smtpConfigured } from "@/lib/mail";
import { companyLogoSrc } from "@/lib/storage";
import { emailBaseUrl } from "@/server/url";
import { AuthError, assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { notifyUsers } from "@/server/notifications";

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || name;
}

function formatWindow(startsAt: Date, endsAt: Date, timeZone: string) {
  const date = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", month: "short", day: "numeric" }).format(startsAt);
  const start = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(startsAt);
  const end = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(endsAt);
  return { date, window: `${start}–${end}` };
}

async function visitContext(visitId: string) {
  return prisma.visit.findUnique({
    where: { id: visitId },
    include: {
      company: true,
      technician: true,
      job: { include: { client: true, property: true } },
      request: { include: { client: true, property: true } },
    },
  });
}

export async function notifyTechnicianAssignment(input: {
  companyId: string;
  technicianId?: string | null;
  previousTechnicianId?: string | null;
  title: string;
  address: string;
  startsAt?: Date | null;
  href: string;
  action: "assigned" | "rescheduled" | "unassigned";
}) {
  const company = await prisma.company.findUnique({ where: { id: input.companyId } });
  const timeZone = company?.timezone || "America/Chicago";
  const when = input.startsAt
    ? new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(input.startsAt)
    : "Time to be scheduled";
  const targetId = input.action === "unassigned" ? input.previousTechnicianId : input.technicianId;
  if (!targetId) return;
  const verb = input.action === "assigned" ? "Assigned" : input.action === "rescheduled" ? "Rescheduled" : "Unassigned";
  await notifyUsers({
    companyId: input.companyId,
    userIds: [targetId],
    event: "assignment",
    title: `${verb}: ${input.title}`,
    body: `${input.address || "Address on the job"} · ${when}`,
    href: input.href,
  });
}

export async function queueVisitReminders(visitId: string) {
  const visit = await visitContext(visitId);
  if (!visit || visit.status !== "SCHEDULED") return;
  await prisma.scheduledNotice.updateMany({
    where: { visitId, status: "PENDING" },
    data: { status: "CANCELED" },
  });
  const offsets = visit.technician?.reminderOffsets?.length ? visit.technician.reminderOffsets : visit.company.reminderOffsets;
  const client = visit.job?.client ?? visit.request?.client;
  const { clientCommSettings } = await import("@/lib/client-identity");
  const clientRemindersOn = client ? clientCommSettings(visit.company, client).visitReminderEnabled : visit.company.visitReminderEnabled !== false;
  for (const offset of offsets) {
    const sendAt = new Date(visit.startsAt.getTime() - offset * 60 * 60 * 1000);
    if (sendAt.getTime() <= Date.now()) continue;
    if (visit.technicianId) {
      await prisma.scheduledNotice.upsert({
        where: { dedupeKey: `tech:${visit.id}:${visit.technicianId}:${offset}:${visit.startsAt.toISOString()}` },
        update: { status: "PENDING", sendAt },
        create: {
          companyId: visit.companyId,
          visitId: visit.id,
          userId: visit.technicianId,
          kind: "TECH_REMINDER",
          offsetHours: offset,
          sendAt,
          dedupeKey: `tech:${visit.id}:${visit.technicianId}:${offset}:${visit.startsAt.toISOString()}`,
        },
      });
    }
  }
  if (clientRemindersOn && visit.company.clientReminderHours && visit.company.clientReminderHours > 0) {
    const sendAt = new Date(visit.startsAt.getTime() - visit.company.clientReminderHours * 60 * 60 * 1000);
    if (client && sendAt.getTime() > Date.now()) {
      await prisma.scheduledNotice.upsert({
        where: { dedupeKey: `client:${visit.id}:${visit.company.clientReminderHours}:${visit.startsAt.toISOString()}` },
        update: { status: "PENDING", sendAt },
        create: {
          companyId: visit.companyId,
          visitId: visit.id,
          clientId: client.id,
          kind: "CLIENT_REMINDER",
          offsetHours: visit.company.clientReminderHours,
          sendAt,
          dedupeKey: `client:${visit.id}:${visit.company.clientReminderHours}:${visit.startsAt.toISOString()}`,
        },
      });
    }
  }
}

export async function cancelVisitReminders(visitId: string) {
  await prisma.scheduledNotice.updateMany({ where: { visitId, status: "PENDING" }, data: { status: "CANCELED" } });
}

export async function sendClientAppointmentNotice(
  visitId: string,
  event: "scheduled" | "rescheduled" | "canceled" | "reminder",
  channels: { email?: boolean },
) {
  const visit = await visitContext(visitId);
  if (!visit) throw new AuthError("That visit was not found.");
  const client = visit.job?.client ?? visit.request?.client;
  const property = visit.job?.property ?? visit.request?.property;
  if (!client) throw new AuthError("That visit has no client.");
  const when = formatWindow(visit.startsAt, visit.endsAt, visit.company.timezone || "America/Chicago");
  const address = property ? `${property.line1}, ${property.city}` : "the service address";
  const tech = visit.technician ? firstName(visit.technician.name) : "our team";
  const baseUrl = emailBaseUrl();
  const link = `${baseUrl}/portal/${client.portalToken}/appointments`;
  const verb = event === "canceled" ? "canceled" : event === "rescheduled" ? "rescheduled" : event === "reminder" ? "coming up" : "scheduled";
  const message = `${visit.company.name}: your appointment is ${verb} for ${when.date}, ${when.window} at ${address}. ${tech} will meet you.`;
  const logo = companyLogoSrc(visit.company);
  const content = portalAppointmentEmail({
    company: visit.company.name,
    message,
    link,
    logoUrl: logo ? `${baseUrl}${logo}` : null,
  });
  const { clientCommSettings } = await import("@/lib/client-identity");
  const settings = clientCommSettings(visit.company, client);
  if (event === "reminder" && !settings.visitReminderEnabled) {
    return { status: "SKIPPED" as const, error: null };
  }
  if (channels.email && client.email) {
    return deliverEmail({
      to: client.email,
      subject: `${visit.company.name} appointment ${verb}`,
      ...content,
      fromName: visit.company.name,
      replyTo: visit.company.email || undefined,
    });
  }
  return { status: "SKIPPED" as const, error: null };
}

export async function sendAppointmentConfirmation(viewer: Viewer, visitId: string, channels: { email?: boolean }) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "schedule.manage");
  const visit = await prisma.visit.findFirst({ where: { id: visitId, companyId } });
  if (!visit) throw new AuthError("That visit is not in your company.");
  await sendClientAppointmentNotice(visitId, "scheduled", channels);
}

export async function maybeAutoSendClientNotice(visitId: string, event: "scheduled" | "rescheduled" | "canceled") {
  const visit = await prisma.visit.findUnique({ where: { id: visitId }, include: { company: true } });
  if (!visit) return;
  const email =
    event === "scheduled" ? visit.company.autoEmailScheduled : event === "rescheduled" ? visit.company.autoEmailRescheduled : visit.company.autoEmailCanceled;
  if (!email) return;
  await sendClientAppointmentNotice(visitId, event, { email }).catch(() => null);
}

export async function processDueNotices(now = new Date()) {
  const due = await prisma.scheduledNotice.findMany({
    where: { status: "PENDING", sendAt: { lte: now } },
    take: 100,
    orderBy: { sendAt: "asc" },
  });
  let sent = 0;
  const emails: { status: string; error: string | null }[] = [];
  for (const notice of due) {
    const claimed = await prisma.scheduledNotice.updateMany({
      where: { id: notice.id, status: "PENDING" },
      data: { status: "SENT", sentAt: now },
    });
    if (claimed.count !== 1) continue;
    const visit = await visitContext(notice.visitId);
    if (!visit || visit.status !== "SCHEDULED") {
      await prisma.scheduledNotice.update({ where: { id: notice.id }, data: { status: "CANCELED" } });
      continue;
    }
    if (notice.kind === "TECH_REMINDER" && notice.userId) {
      const title = visit.job?.title ?? visit.request?.title ?? "Visit";
      const property = visit.job?.property ?? visit.request?.property;
      await notifyUsers({
        companyId: visit.companyId,
        userIds: [notice.userId],
        event: "visitReminder",
        title: `Reminder: ${title}`,
        body: `${property ? `${property.line1}, ${property.city}` : "Address on the job"} · ${formatWindow(visit.startsAt, visit.endsAt, visit.company.timezone).window}`,
        href: visit.jobId ? `/jobs/${visit.jobId}` : "/schedule",
      });
    }
    if (notice.kind === "CLIENT_REMINDER") {
      const delivery = await sendClientAppointmentNotice(visit.id, "reminder", { email: true }).catch(() => ({
        status: "FAILED" as const,
        error: "The reminder email could not be sent.",
      }));
      emails.push({ status: delivery.status, error: delivery.error });
    }
    sent += 1;
  }
  return { processed: due.length, sent, smtpConfigured: smtpConfigured(), emails };
}
