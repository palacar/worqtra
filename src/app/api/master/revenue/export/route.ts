import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { exportMasterRevenueCsv, type RevenuePeriod } from "@/server/revenue";
import { requireViewer } from "@/server/viewer";

export async function GET(request: Request) {
  try {
    const viewer = await requireViewer();
    const url = new URL(request.url);
    const csv = await exportMasterRevenueCsv(viewer, {
      period: (url.searchParams.get("period") as RevenuePeriod) || "month",
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      companyId: url.searchParams.get("companyId") ?? undefined,
    });
    return new NextResponse(csv, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="worqtra-revenue.csv"',
      },
    });
  } catch (error) {
    const known = actionFailure(error, "The revenue export could not be created.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
