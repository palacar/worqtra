import { createHash, randomBytes } from "crypto";
import { cookies } from "next/headers";

export const PORTAL_SESSION_COOKIE = "worqtra_portal";

export function hashPortalToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function newPortalSecret() {
  return randomBytes(32).toString("base64url");
}

export async function setPortalSessionCookie(token: string) {
  const jar = await cookies();
  jar.set(PORTAL_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearPortalSessionCookie() {
  const jar = await cookies();
  jar.delete(PORTAL_SESSION_COOKIE);
}

export async function readPortalSessionCookie() {
  const jar = await cookies();
  return jar.get(PORTAL_SESSION_COOKIE)?.value ?? null;
}
