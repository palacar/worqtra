import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { cancelOpportunity } from "@/server/opportunities";
import { requireViewer } from "@/server/viewer";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as { reason?: string } | null;
  try {
    const viewer = await requireViewer();
    await cancelOpportunity(viewer, (await context.params).id, body?.reason);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const known = actionFailure(error, "The work order could not be canceled.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
