import { prisma } from "@/lib/db";
import { LEGAL_VERSIONS } from "@/lib/legal";
import type { Viewer } from "@/lib/guards";

export async function recordLegalAcceptance(input: { userId: string; companyId?: string | null; ip?: string }) {
  return prisma.legalAcceptance.create({
    data: {
      userId: input.userId,
      companyId: input.companyId ?? null,
      termsVersion: LEGAL_VERSIONS.terms,
      privacyVersion: LEGAL_VERSIONS.privacy,
      dpaVersion: LEGAL_VERSIONS.dpa,
      ip: input.ip ?? "",
    },
  });
}

export async function companyNeedsLegalAcceptance(viewer: Viewer) {
  if (viewer.role !== "ADMIN" || !viewer.companyId || viewer.supportMode) return false;
  const latest = await prisma.legalAcceptance.findFirst({
    where: { companyId: viewer.companyId },
    orderBy: { acceptedAt: "desc" },
  });
  if (!latest) return false;
  return latest.termsVersion !== LEGAL_VERSIONS.terms || latest.privacyVersion !== LEGAL_VERSIONS.privacy || latest.dpaVersion !== LEGAL_VERSIONS.dpa;
}
