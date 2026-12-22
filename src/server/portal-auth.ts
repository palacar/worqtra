import { prisma } from "@/lib/db";
import { deliverEmail, escapeHtml, smtpConfigured } from "@/lib/mail";
import { hashPortalToken, newPortalSecret } from "@/lib/portal-session";

const MAGIC_LINK_MS = 24 * 60 * 60 * 1000;
const SESSION_MS = 14 * 24 * 60 * 60 * 1000;

export const PORTAL_LOGIN_NOTICE = "If that email is on file, we sent a sign-in link. Check your inbox.";

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export async function requestPortalMagicLink(email: string, baseUrl: string) {
  const normalized = normalizeEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return { notice: PORTAL_LOGIN_NOTICE, created: 0, demo: !smtpConfigured() };
  }
  const tokens: string[] = [];
  const clients = await prisma.client.findMany({
    where: {
      email: { equals: normalized, mode: "insensitive" },
      company: { status: "ACTIVE" },
    },
    include: { company: true },
  });
  for (const client of clients) {
    const token = newPortalSecret();
    tokens.push(token);
    await prisma.portalMagicLink.create({
      data: {
        clientId: client.id,
        tokenHash: hashPortalToken(token),
        expiresAt: new Date(Date.now() + MAGIC_LINK_MS),
      },
    });
    const link = `${baseUrl}/portal/auth?token=${encodeURIComponent(token)}`;
    const subject = `Sign in to your ${client.company.name} client portal`;
    const html = `<div style="font-family:Georgia,serif;color:#0f172a;line-height:1.5">
      <p>Use this link to open your ${escapeHtml(client.company.name)} client portal. It expires in 24 hours.</p>
      <p><a href="${escapeHtml(link)}" style="display:inline-block;background:#9a3412;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px">Open client portal</a></p>
      <p style="font-size:13px;color:#666">Or copy this link:<br>${escapeHtml(link)}</p>
    </div>`;
    const text = `Open your ${client.company.name} client portal:\n${link}\n\nThis link expires in 24 hours.`;
    const delivered = await deliverEmail({ to: normalized, subject, html, text });
    if (delivered.status === "STUBBED") {
      console.info(`Portal magic link for ${normalized} (${client.company.name}): ${link}`);
    }
  }
  return { notice: PORTAL_LOGIN_NOTICE, created: clients.length, demo: !smtpConfigured(), tokens };
}

export async function consumePortalMagicLink(token: string) {
  if (!token || token.length < 20) return null;
  const record = await prisma.portalMagicLink.findUnique({
    where: { tokenHash: hashPortalToken(token) },
    include: { client: { include: { company: true } } },
  });
  if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) return null;
  if (record.client.company.status !== "ACTIVE") return null;
  await prisma.portalMagicLink.update({ where: { id: record.id }, data: { usedAt: new Date() } });
  const sessionToken = newPortalSecret();
  await prisma.portalSession.create({
    data: {
      clientId: record.clientId,
      tokenHash: hashPortalToken(sessionToken),
      expiresAt: new Date(Date.now() + SESSION_MS),
    },
  });
  return { sessionToken, portalToken: record.client.portalToken, clientId: record.clientId };
}

export async function clientFromPortalSession(sessionToken: string | null) {
  if (!sessionToken) return null;
  const session = await prisma.portalSession.findUnique({
    where: { tokenHash: hashPortalToken(sessionToken) },
    include: { client: { include: { company: true } } },
  });
  if (!session || session.expiresAt.getTime() <= Date.now()) return null;
  if (session.client.company.status !== "ACTIVE") return null;
  return session.client;
}

export async function clearPortalSession(sessionToken: string | null) {
  if (!sessionToken) return;
  await prisma.portalSession.deleteMany({ where: { tokenHash: hashPortalToken(sessionToken) } });
}
