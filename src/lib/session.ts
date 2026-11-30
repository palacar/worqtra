import { cookies } from "next/headers";
import { SESSION_COOKIE, signSession } from "@/lib/jwt";

export { SESSION_COOKIE };

export async function setSessionCookie(userId: string, role: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, await signSession(userId, role), {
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
}
