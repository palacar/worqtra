import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { clockIn, clockOut } from "@/server/time";
import { requireViewer } from "@/server/viewer";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as {
    action?: "in" | "out";
    jobId?: string | null;
    notes?: string;
    lat?: number | null;
    lng?: number | null;
    accuracy?: number | null;
    capturedAt?: string | null;
    unavailableReason?: string | null;
  } | null;
  try {
    const viewer = await requireViewer();
    const location = {
      lat: body?.lat,
      lng: body?.lng,
      accuracy: body?.accuracy,
      capturedAt: body?.capturedAt,
      unavailableReason: body?.unavailableReason,
    };
    const entry = body?.action === "out" ? await clockOut(viewer, body.notes, location) : await clockIn(viewer, body?.jobId, location);
    return NextResponse.json({ ok: true, id: entry.id, clockIn: entry.clockIn, clockOut: entry.clockOut });
  } catch (error) {
    const known = actionFailure(error, "The punch could not be saved.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
