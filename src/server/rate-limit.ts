import { prisma } from "@/lib/db";
import { AuthError } from "@/lib/guards";

export async function hitRateLimit(key: string, limit: number, windowMs: number, lockMs = 0) {
  const now = new Date();
  const row = await prisma.rateLimitBucket.findUnique({ where: { key } });
  if (row?.lockedUntil && row.lockedUntil > now) {
    throw new AuthError("Too many attempts. Try again later.");
  }
  const fresh = !row || now.getTime() - row.windowStart.getTime() > windowMs;
  const count = fresh ? 1 : row.count + 1;
  const lockedUntil = lockMs && count >= limit ? new Date(now.getTime() + lockMs) : null;
  await prisma.rateLimitBucket.upsert({
    where: { key },
    create: { key, count, windowStart: now, lockedUntil },
    update: { count, windowStart: fresh ? now : row!.windowStart, lockedUntil },
  });
  if (count > limit) throw new AuthError("Too many attempts. Try again later.");
}

export async function clearRateLimit(key: string) {
  await prisma.rateLimitBucket.deleteMany({ where: { key } });
}
