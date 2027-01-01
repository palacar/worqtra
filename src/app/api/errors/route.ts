import { NextResponse } from "next/server";
import { captureError } from "@/server/error-monitor";
import { getViewer } from "@/server/viewer";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { message?: string; stack?: string; route?: string } | null;
  const viewer = await getViewer();
  await captureError({
    message: String(body?.message ?? "Client error").slice(0, 500),
    stack: String(body?.stack ?? "").slice(0, 4000),
    route: String(body?.route ?? "").slice(0, 200),
    companyId: viewer?.companyId,
    userId: viewer?.userId,
  });
  return NextResponse.json({ ok: true });
}
