import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { sendAppointmentConfirmation } from "@/server/appointment-notices";
import { requireViewer } from "@/server/viewer";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await requireViewer();
  try {
    await sendAppointmentConfirmation(viewer, (await context.params).id, { email: true });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const known = actionFailure(error, "The appointment email could not be sent.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
