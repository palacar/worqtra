import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "fieldline_session";

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 16) {
    throw new Error("Set AUTH_SECRET to a random string of at least 16 characters.");
  }
  return new TextEncoder().encode(value);
}

export async function signSession(userId: string, role: string) {
  return new SignJWT({ userId, role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("14d")
    .sign(secret());
}

export async function readSession(token: string) {
  try {
    const { payload } = await jwtVerify(token, secret());
    if (typeof payload.userId !== "string") return null;
    const role = typeof payload.role === "string" ? payload.role : null;
    return { userId: payload.userId, role };
  } catch {
    return null;
  }
}
