import { NextResponse } from "next/server";
import { AuthError } from "@/lib/guards";
import { asActionError } from "@/server/errors";
import { omitClientPrice } from "@/lib/opportunity-pricing";
import { acceptOpportunity } from "@/server/opportunities";
import { requireViewer } from "@/server/viewer";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    const viewer = await requireViewer();
    const opportunity = await acceptOpportunity(viewer, (await context.params).id);
    return NextResponse.json({ ok: true, opportunity: omitClientPrice(opportunity), jobId: opportunity.linkedJobId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "This work order is no longer available") {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    const known = asActionError(error);
    if (known) return NextResponse.json({ error: known.error }, { status: 400 });
    if (error instanceof AuthError || (error instanceof Error && error.name === "AuthError")) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    return NextResponse.json({ error: "The work order could not be accepted." }, { status: 500 });
  }
}
