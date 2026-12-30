import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { shareEstimateLink } from "@/server/quote-link";
import { requireViewer } from "@/server/viewer";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const viewer = await requireViewer();
  if (viewer.role === "TECHNICIAN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const result = await shareEstimateLink(viewer, (await context.params).id);
    return NextResponse.json({ ok: true, link: result.link });
  } catch (error) {
    const known = actionFailure(error, "The quote link could not be created.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
