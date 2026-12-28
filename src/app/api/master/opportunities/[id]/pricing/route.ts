import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { updateOpportunityPricing } from "@/server/opportunities";
import { requireViewer } from "@/server/viewer";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as { clientPriceCents?: number | null; payoutCents?: number | null } | null;
  try {
    const viewer = await requireViewer();
    const opportunity = await updateOpportunityPricing(viewer, (await context.params).id, {
      clientPriceCents: body?.clientPriceCents === undefined ? undefined : body.clientPriceCents == null ? null : Number(body.clientPriceCents),
      payoutCents: body?.payoutCents === undefined ? undefined : body.payoutCents == null ? null : Number(body.payoutCents),
    });
    return NextResponse.json({ ok: true, opportunity });
  } catch (error) {
    const known = actionFailure(error, "Pricing could not be updated.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
