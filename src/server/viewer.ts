import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import type { Viewer } from "@/lib/guards";
import { normalizeLang } from "@/lib/i18n";
import { readSession, SESSION_COOKIE } from "@/lib/jwt";
import { SUPPORT_COOKIE } from "@/lib/session";

export async function getViewer(): Promise<Viewer | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await readSession(token);
  if (!session) return null;
  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || !user.active) return null;
  if (session.sessionEpoch !== user.sessionEpoch) return null;
  const supportCompanyId = user.role === "MASTER" ? jar.get(SUPPORT_COOKIE)?.value ?? null : null;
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
  };
}

export async function requireViewer() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  return viewer;
}
