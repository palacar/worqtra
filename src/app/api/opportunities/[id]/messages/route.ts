import { NextResponse } from "next/server";
import { asActionError } from "@/server/errors";
import { postOpportunityMessage } from "@/server/opportunities";
import { requireViewer } from "@/server/viewer";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as { body?: string } | null;
  try {
    const viewer = await requireViewer();
    const message = await postOpportunityMessage(viewer, (await context.params).id, String(body?.body ?? ""));
    return NextResponse.json({ ok: true, message });
  } catch (error) {
    const known = asActionError(error);
    return NextResponse.json({ error: known?.error ?? "The message could not be sent." }, { status: known ? 400 : 500 });
  }
}
