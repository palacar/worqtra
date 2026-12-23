import { cookies } from "next/headers";
import { SESSION_COOKIE, signSession } from "@/lib/jwt";

export { SESSION_COOKIE };

export const SUPPORT_COOKIE = "supportCompanyId";

export async function setSessionCookie(userId: string, role: string, sessionEpoch = 0) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, await signSession(userId, role, sessionEpoch), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(SUPPORT_COOKIE);
}

export async function setSupportCookie(companyId: string) {
  const jar = await cookies();
  jar.set(SUPPORT_COOKIE, companyId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
}

export async function clearSupportCookie() {
  const jar = await cookies();
  jar.delete(SUPPORT_COOKIE);
}

export async function readSupportCookie() {
  const jar = await cookies();
  return jar.get(SUPPORT_COOKIE)?.value ?? null;
}
