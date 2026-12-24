import { NextResponse } from "next/server";
import { activateSignupCheckout } from "@/server/signup";
import { setSessionCookie } from "@/lib/session";
import { asActionError } from "@/server/errors";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get("session_id") ?? "";
  try {
    const { user } = await activateSignupCheckout(sessionId);
    await setSessionCookie(user.id, user.role, user.sessionEpoch);
    return NextResponse.redirect(new URL("/dashboard", url.origin));
  } catch (error) {
    const known = asActionError(error);
    const next = new URL("/signup", url.origin);
    next.searchParams.set("checkout", "error");
    if (known?.error) next.searchParams.set("error", known.error);
    return NextResponse.redirect(next);
  }
}
