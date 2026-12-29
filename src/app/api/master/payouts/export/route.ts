import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { exportWeeklyPayoutCsv, type PayoutPeriod } from "@/server/vendor-payouts";
import { requireViewer } from "@/server/viewer";

export async function GET(request: Request) {
  try {
    const viewer = await requireViewer();
    const url = new URL(request.url);
    const csv = await exportWeeklyPayoutCsv(viewer, {
      period: (url.searchParams.get("period") as PayoutPeriod) || "this-week",
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      completedOnly: url.searchParams.get("completedOnly") !== "false",
    });
    return new NextResponse(csv, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="worqtra-vendor-payouts.csv"',
      },
    });
  } catch (error) {
    const known = actionFailure(error, "The payout CSV could not be created.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
