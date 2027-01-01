import { NextResponse } from "next/server";
import { asActionError } from "@/server/errors";
import { quoteSignup, startSignup } from "@/server/signup";
import { setSessionCookie } from "@/lib/session";
import { appBaseUrl } from "@/server/url";

function refuseCrossSite(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  return Boolean(site && site !== "same-origin" && site !== "none");
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  try {
    const quote = await quoteSignup(url.searchParams.get("plan") ?? "STARTER", url.searchParams.get("code") ?? "");
    return NextResponse.json({ ok: true, ...quote });
  } catch (error) {
    const known = asActionError(error);
    return NextResponse.json({ ok: false, error: known?.error ?? "That promo code is not valid." }, { status: 400 });
  }
}

export async function POST(request: Request) {
  if (refuseCrossSite(request)) return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
  const { hitRateLimit } = await import("@/server/rate-limit");
  try {
    await hitRateLimit(`signup:${request.headers.get("x-forwarded-for") || "local"}`, 8, 60 * 60 * 1000, 60 * 60 * 1000);
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Too many attempts." }, { status: 429 });
  }
  const body = await request.json().catch(() => null);
  try {
    const result = await startSignup(body, await appBaseUrl());
    if (result.checkoutUrl) {
      return NextResponse.json({ ok: true, checkoutUrl: result.checkoutUrl, dueTodayCents: result.dueTodayCents });
    }
    await setSessionCookie(result.user.id, result.user.role, result.user.sessionEpoch);
    return NextResponse.json({ ok: true, redirect: "/dashboard", dueTodayCents: 0 });
  } catch (error) {
    const known = asActionError(error);
    return NextResponse.json({ ok: false, error: known?.error ?? "The workspace could not be created." }, { status: known ? 400 : 500 });
  }
}
