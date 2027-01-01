import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";

async function sendAlert(subject: string, text: string, html: string) {
  const { deliverEmail } = await import("@/lib/mail");
  await deliverEmail({ to: ALERT_TO, subject, text, html }).catch(() => undefined);
}

const ALERT_TO = process.env.MASTER_ALERT_EMAIL?.trim() || "lineremodeling@gmail.com";
const SIX_HOURS = 6 * 60 * 60 * 1000;

function fingerprint(message: string, stack: string, route: string) {
  return createHash("sha256").update(`${message}\n${stack.split("\n").slice(0, 4).join("\n")}\n${route}`).digest("hex");
}

export async function captureError(input: {
  message: string;
  stack?: string;
  route?: string;
  companyId?: string | null;
  userId?: string | null;
}) {
  const message = input.message.slice(0, 500) || "Unknown error";
  const stack = (input.stack ?? "").slice(0, 4000);
  const route = (input.route ?? "").slice(0, 200);
  const key = fingerprint(message, stack, route);
  const existing = await prisma.errorEvent.findUnique({ where: { fingerprint: key } });
  const event = existing
    ? await prisma.errorEvent.update({
        where: { id: existing.id },
        data: {
          count: { increment: 1 },
          lastSeen: new Date(),
          resolvedAt: null,
          companyId: input.companyId ?? existing.companyId,
          userId: input.userId ?? existing.userId,
        },
      })
    : await prisma.errorEvent.create({
        data: {
          fingerprint: key,
          message,
          stack,
          route,
          companyId: input.companyId ?? null,
          userId: input.userId ?? null,
        },
      });
  const due = !event.lastEmailedAt || Date.now() - event.lastEmailedAt.getTime() > SIX_HOURS;
  if (!existing || due) {
    await sendAlert(
      existing ? `Worqtra error repeated: ${message}` : `Worqtra new error: ${message}`,
      `${message}\nRoute: ${route}\nCount: ${event.count}\n\n${stack}`,
      `<p>${message}</p><p>Route: ${route}</p><p>Count: ${event.count}</p>`,
    );
    await prisma.errorEvent.update({ where: { id: event.id }, data: { lastEmailedAt: new Date() } });
  }
  return event;
}

export async function sendErrorDigest() {
  const since = new Date(Date.now() - SIX_HOURS);
  const rows = await prisma.errorEvent.findMany({
    where: { resolvedAt: null, lastSeen: { gte: since }, lastEmailedAt: { lt: since } },
    orderBy: { lastSeen: "desc" },
    take: 20,
  });
  if (!rows.length) return 0;
  await sendAlert(
    `Worqtra error digest: ${rows.length} open`,
    rows.map((row) => `${row.count}× ${row.message} (${row.route})`).join("\n"),
    `<ul>${rows.map((row) => `<li>${row.count}× ${row.message}</li>`).join("")}</ul>`,
  );
  await prisma.errorEvent.updateMany({ where: { id: { in: rows.map((row) => row.id) } }, data: { lastEmailedAt: new Date() } });
  return rows.length;
}
