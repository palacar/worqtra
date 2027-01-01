import { cookies, headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { assertMasterAbility, type Viewer } from "@/lib/guards";
import { normalizeLang } from "@/lib/i18n";
import { readSession, SESSION_COOKIE } from "@/lib/jwt";
import { masterAbilityForPath, resolveMasterPermissions, type MasterAbility } from "@/lib/master-permissions";
import { SUPPORT_COOKIE } from "@/lib/session";

export async function getViewer(): Promise<Viewer | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await readSession(token);
  if (!session) return null;
  let user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || !user.active) return null;
  if (session.sessionEpoch !== user.sessionEpoch) return null;
  if (user.role === "MASTER") {
    const owner = await prisma.user.findFirst({ where: { role: "MASTER", isMasterOwner: true }, select: { id: true } });
    if (!owner) {
      const { ensureMasterOwner } = await import("@/server/master-owner");
      await ensureMasterOwner();
      user = (await prisma.user.findUnique({ where: { id: session.userId } })) ?? user;
    }
  }
  const masterPermissions = user.role === "MASTER" ? resolveMasterPermissions(user) : undefined;
  const supportCompanyId =
    user.role === "MASTER" && (user.isMasterOwner || masterPermissions?.supportMode) ? jar.get(SUPPORT_COOKIE)?.value ?? null : null;
  if (supportCompanyId) {
    const company = await prisma.company.findUnique({ where: { id: supportCompanyId }, select: { id: true } });
    if (company) {
      return {
        userId: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        companyId: company.id,
        supportMode: true,
        preferredLanguage: normalizeLang(user.preferredLanguage),
        isMasterOwner: user.isMasterOwner,
        masterPermissions,
        canEditTimesheets: true,
        canDeleteClients: true,
      };
    }
  }
  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    companyId: user.companyId,
    preferredLanguage: normalizeLang(user.preferredLanguage),
    isMasterOwner: user.isMasterOwner,
    masterPermissions,
    canEditTimesheets: user.role === "ADMIN" || user.canEditTimesheets,
    canDeleteClients: user.role === "ADMIN" || user.canDeleteClients,
  };
}

export async function requireViewer() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  return viewer;
}

export async function requireMasterViewer(ability?: MasterAbility) {
  const viewer = await requireViewer();
  if (viewer.role !== "MASTER") redirect("/dashboard");
  const pathname = (await headers()).get("x-pathname") ?? "";
  const needed = ability ?? masterAbilityForPath(pathname);
  if (needed) {
    try {
      assertMasterAbility(viewer, needed);
    } catch {
      forbidden();
    }
  }
  return viewer;
}
