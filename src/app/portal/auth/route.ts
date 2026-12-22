import { NextResponse } from "next/server";
import { consumePortalMagicLink } from "@/server/portal-auth";
import { PORTAL_SESSION_COOKIE } from "@/lib/portal-session";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token") ?? "";
  const consumed = await consumePortalMagicLink(token);
  if (!consumed) {
    return NextResponse.redirect(new URL("/portal/login?error=expired", url.origin));
  }
  const response = NextResponse.redirect(new URL(`/portal/${consumed.portalToken}`, url.origin));
  response.cookies.set(PORTAL_SESSION_COOKIE, consumed.sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
  return response;
}
