import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { getWeeklyPayoutRollup, recordManualPayout, sendMercuryPayout, sendStripeGlobalPayout, type PayoutPeriod } from "@/server/vendor-payouts";
import { requireViewer } from "@/server/viewer";

export async function GET(request: Request) {
  try {
    const viewer = await requireViewer();
    const url = new URL(request.url);
    const rollup = await getWeeklyPayoutRollup(viewer, {
      period: (url.searchParams.get("period") as PayoutPeriod) || "this-week",
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      completedOnly: url.searchParams.get("completedOnly") !== "false",
    });
    return NextResponse.json(rollup);
  } catch (error) {
    const known = actionFailure(error, "Payouts could not be loaded.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as {
    action?: string;
    companyId?: string;
    workOrderIds?: string[];
    provider?: "MANUAL_ACH" | "CHECK" | "OTHER";
    reference?: string;
    note?: string;
  } | null;
  try {
    const viewer = await requireViewer();
    const companyId = body?.companyId ?? "";
    const workOrderIds = body?.workOrderIds ?? [];
    const payout =
      body?.action === "mercury"
        ? await sendMercuryPayout(viewer, { companyId, workOrderIds })
        : body?.action === "stripe"
          ? await sendStripeGlobalPayout(viewer, { companyId, workOrderIds })
          : await recordManualPayout(viewer, {
              companyId,
              workOrderIds,
              provider: body?.provider ?? "MANUAL_ACH",
              reference: body?.reference,
              note: body?.note,
            });
    return NextResponse.json({ ok: true, payout: { id: payout.id, status: payout.status, amountCents: payout.amountCents } });
  } catch (error) {
    const known = actionFailure(error, "The payout could not be recorded.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
