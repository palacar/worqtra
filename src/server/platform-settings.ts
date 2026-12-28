import { prisma } from "@/lib/db";
import { AuthError, ForbiddenError, type Viewer } from "@/lib/guards";
import { platformFeeCents } from "@/lib/platform-fee";

export async function getPlatformSettings() {
  return prisma.platformSetting.upsert({
    where: { id: "platform" },
    update: {},
    create: { id: "platform", invoicePlatformFeeBps: 100, invoicePlatformFeeFlatCents: 0 },
  });
}

export async function updatePlatformFee(
  viewer: Viewer,
  input: { invoicePlatformFeeBps: number; invoicePlatformFeeFlatCents: number },
) {
  if (viewer.role !== "MASTER" || viewer.supportMode) throw new AuthError("Only the platform master can do that.");
  if (!viewer.isMasterOwner) throw new ForbiddenError("Forbidden");
  const bps = Math.round(input.invoicePlatformFeeBps);
  const flat = Math.round(input.invoicePlatformFeeFlatCents);
  if (bps < 0 || bps > 1000) throw new AuthError("Platform fee must be between 0% and 10%.");
  if (flat < 0 || flat > 100000) throw new AuthError("Flat fee is out of range.");
  return prisma.platformSetting.upsert({
    where: { id: "platform" },
    update: { invoicePlatformFeeBps: bps, invoicePlatformFeeFlatCents: flat },
    create: { id: "platform", invoicePlatformFeeBps: bps, invoicePlatformFeeFlatCents: flat },
  });
}

export async function feeForAmount(amountCents: number) {
  const settings = await getPlatformSettings();
  return platformFeeCents(amountCents, settings.invoicePlatformFeeBps, settings.invoicePlatformFeeFlatCents);
}
