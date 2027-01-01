import { prisma } from "@/lib/db";

async function sendAlert(subject: string, text: string) {
  const { deliverEmail } = await import("@/lib/mail");
  await deliverEmail({ to: ALERT_TO, subject, text, html: `<p>${text}</p>` }).catch(() => undefined);
}

const ALERT_TO = process.env.MASTER_ALERT_EMAIL?.trim() || "lineremodeling@gmail.com";
const TARGETS = ["https://app.worqtra.com/api/health", "https://worqtra.com"];

async function ping(target: string) {
  try {
    const response = await fetch(target, { redirect: "follow", signal: AbortSignal.timeout(8000) });
    const ok = target.endsWith("/api/health") ? response.ok && (await response.json().catch(() => null))?.ok === true : response.ok;
    return { ok, status: response.status, detail: ok ? "ok" : `HTTP ${response.status}` };
  } catch (error) {
    return { ok: false, status: 0, detail: error instanceof Error ? error.message : "Request failed" };
  }
}

export async function runUptimeChecks() {
  const results = [];
  for (const target of TARGETS) {
    const result = await ping(target);
    await prisma.uptimeCheck.create({ data: { target, ...result } });
    const recent = await prisma.uptimeCheck.findMany({ where: { target }, orderBy: { checkedAt: "desc" }, take: 3 });
    const failedTwice = recent.length >= 2 && !recent[0].ok && !recent[1].ok;
    const recovered = recent.length >= 2 && recent[0].ok && !recent[1].ok && recent[2] && !recent[2].ok;
    if (failedTwice && recent[2]?.ok !== false) {
      await sendAlert(`Worqtra uptime failed: ${target}`, `${target} failed twice in a row. ${result.detail}`);
    }
    if (recovered) {
      await sendAlert(`Worqtra recovered: ${target}`, `${target} is responding again.`);
    }
    results.push({ target, ...result });
  }
  const stale = await prisma.uptimeCheck.findMany({ orderBy: { checkedAt: "desc" }, skip: 200, select: { id: true } });
  if (stale.length) await prisma.uptimeCheck.deleteMany({ where: { id: { in: stale.map((row) => row.id) } } });
  return results;
}
