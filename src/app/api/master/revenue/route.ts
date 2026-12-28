import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { getMasterRevenueReport, type RevenuePeriod } from "@/server/revenue";
import { requireViewer } from "@/server/viewer";

export async function GET(request: Request) {
  try {
    const viewer = await requireViewer();
    const url = new URL(request.url);
    const report = await getMasterRevenueReport(viewer, {
      period: (url.searchParams.get("period") as RevenuePeriod) || "month",
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      companyId: url.searchParams.get("companyId") ?? undefined,
    });
    return NextResponse.json(report);
  } catch (error) {
    const known = actionFailure(error, "Revenue could not be loaded.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
