import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { createAndSendOpportunity } from "@/server/opportunities";
import { requireViewer } from "@/server/viewer";
import type { Plan, WorkPricingMode } from "@prisma/client";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  try {
    const viewer = await requireViewer();
    const opportunity = await createAndSendOpportunity(viewer, {
      title: String(body?.title ?? ""),
      workOrderNumber: String(body?.workOrderNumber ?? ""),
      description: String(body?.description ?? ""),
      trades: Array.isArray(body?.trades) ? body.trades.map(String) : [],
      propertyAddress: String(body?.propertyAddress ?? ""),
      city: String(body?.city ?? ""),
      state: String(body?.state ?? ""),
      zip: String(body?.zip ?? ""),
      contactName: String(body?.contactName ?? ""),
      contactPhone: String(body?.contactPhone ?? ""),
      contactEmail: String(body?.contactEmail ?? ""),
      pricingMode: (body?.pricingMode === "REQUEST_QUOTE" ? "REQUEST_QUOTE" : "FIXED_PAYOUT") as WorkPricingMode,
      payoutCents: body?.payoutCents == null ? null : Number(body.payoutCents),
      clientPriceCents: body?.clientPriceCents == null || body?.clientPriceCents === "" ? null : Number(body.clientPriceCents),
      dueDate: String(body?.dueDate ?? "") || null,
      acceptWindowMinutes: Number(body?.acceptWindowMinutes ?? 0),
      targetMode: body?.targetMode === "SELECTED" ? "SELECTED" : "ALL",
      companyIds: Array.isArray(body?.companyIds) ? body.companyIds.map(String) : [],
      filterState: String(body?.filterState ?? ""),
      filterCity: String(body?.filterCity ?? ""),
      filterPlan: (String(body?.filterPlan ?? "") as Plan | "") || "",
    });
    return NextResponse.json({ ok: true, id: opportunity.id });
  } catch (error) {
    const known = actionFailure(error, "The work order could not be sent.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
