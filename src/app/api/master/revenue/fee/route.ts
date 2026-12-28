import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { getPlatformSettings, updatePlatformFee } from "@/server/platform-settings";
import { requireViewer } from "@/server/viewer";

export async function GET() {
  try {
    const viewer = await requireViewer();
    if (viewer.role !== "MASTER") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const settings = await getPlatformSettings();
    return NextResponse.json(settings);
  } catch (error) {
    const known = actionFailure(error, "Platform fee could not be loaded.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as { invoicePlatformFeeBps?: number; invoicePlatformFeeFlatCents?: number; percent?: number; flat?: number } | null;
  try {
    const viewer = await requireViewer();
    const settings = await updatePlatformFee(viewer, {
      invoicePlatformFeeBps: body?.invoicePlatformFeeBps ?? Math.round(Number(body?.percent ?? 0) * 100),
      invoicePlatformFeeFlatCents: body?.invoicePlatformFeeFlatCents ?? Math.round(Number(body?.flat ?? 0) * 100),
    });
    return NextResponse.json({ ok: true, settings });
  } catch (error) {
    const known = actionFailure(error, "Platform fee could not be saved.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
