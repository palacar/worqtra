import { NextResponse } from "next/server";
import { FORGOT_PASSWORD_NOTICE, requestPasswordReset } from "@/server/password-reset";
import { appBaseUrl } from "@/server/url";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as { email?: string } | null;
  const { hitRateLimit } = await import("@/server/rate-limit");
  try {
    await hitRateLimit(`reset:${String(body?.email ?? "").toLowerCase()}`, 5, 15 * 60 * 1000, 15 * 60 * 1000);
  } catch {
    return NextResponse.json({ ok: true, notice: FORGOT_PASSWORD_NOTICE });
  }
  await requestPasswordReset(String(body?.email ?? ""), await appBaseUrl());
  return NextResponse.json({ ok: true, notice: FORGOT_PASSWORD_NOTICE });
}
