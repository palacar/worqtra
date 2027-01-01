import { createHash, randomBytes } from "crypto";
import { prisma } from "@/lib/db";
import { deliverEmail } from "@/lib/mail";
import { masterInviteEmail, passwordResetEmail } from "@/lib/password-reset-email";
import { hashPassword } from "@/lib/password";
import { configuredAppUrl } from "@/server/url";

export const FORGOT_PASSWORD_NOTICE = "If an account exists for that email, we sent a password reset link.";
const RESET_MS = 60 * 60 * 1000;

export function hashResetToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function newResetToken() {
  return randomBytes(32).toString("hex");
}

function resetFromAddress() {
  const configured = process.env.SMTP_FROM?.trim();
  if (configured) return configured.includes("<") ? configured : `"Worqtra" <${configured}>`;
  return `"Worqtra" <notifications@worqtra.com>`;
}

export async function requestPasswordReset(email: string, baseUrl = configuredAppUrl() || "http://127.0.0.1:43123") {
  const normalized = email.trim().toLowerCase();
  const user = normalized
    ? await prisma.user.findUnique({ where: { email: normalized } })
    : null;
  if (!user || !user.active) {
    return { ok: true as const, notice: FORGOT_PASSWORD_NOTICE, sent: false };
  }
  const token = newResetToken();
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: hashResetToken(token),
      expiresAt: new Date(Date.now() + RESET_MS),
    },
  });
  const link = `${baseUrl.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(token)}`;
  const content = passwordResetEmail(link);
  const delivered = await deliverEmail({
    to: user.email,
    subject: content.subject,
    html: content.html,
    text: content.text,
    from: resetFromAddress(),
  });
  if (delivered.status === "STUBBED") {
    console.log(`Password reset email stubbed for ${user.email}.`);
  }
  return { ok: true as const, notice: FORGOT_PASSWORD_NOTICE, sent: delivered.status !== "FAILED", token };
}

const INVITE_MS = 24 * 60 * 60 * 1000;

export async function issuePasswordSetupToken(
  user: { id: string; email: string; name: string },
  options: { hours?: number; invite?: boolean; baseUrl?: string } = {},
) {
  const token = newResetToken();
  const hours = options.hours ?? (options.invite ? 24 : 1);
  await prisma.passwordResetToken.updateMany({
    where: { userId: user.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: hashResetToken(token),
      expiresAt: new Date(Date.now() + (options.invite ? INVITE_MS : hours * 60 * 60 * 1000)),
    },
  });
  const baseUrl = (options.baseUrl || configuredAppUrl() || "http://127.0.0.1:43123").replace(/\/$/, "");
  const link = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;
  const content = options.invite ? masterInviteEmail(link, user.name) : passwordResetEmail(link);
  try {
    const delivered = await deliverEmail({
      to: user.email,
      subject: content.subject,
      html: content.html,
      text: content.text,
      from: resetFromAddress(),
    });
    if (delivered.status === "STUBBED") {
      console.log(`Password setup for ${user.email}: ${link}`);
    }
    return { token, link, sent: delivered.status !== "FAILED" };
  } catch {
    return { token, link, sent: false };
  }
}

export async function resetPasswordWithToken(token: string, password: string) {
  const { passwordProblem } = await import("@/lib/password-rules");
  const problem = passwordProblem(password);
  if (problem) {
    return { ok: false as const, error: problem };
  }
  const tokenHash = hashResetToken(token.trim());
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });
  if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now() || !record.user.active) {
    return { ok: false as const, error: "This reset link is invalid or expired." };
  }
  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: {
        passwordHash: await hashPassword(password),
        sessionEpoch: { increment: 1 },
      },
    }),
    prisma.passwordResetToken.updateMany({
      where: { userId: record.userId, usedAt: null },
      data: { usedAt: now },
    }),
  ]);
  return { ok: true as const };
}
