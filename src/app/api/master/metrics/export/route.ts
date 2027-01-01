import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { defaultMetricsRange, exportMasterMetricsCsv } from "@/server/metrics";
import { requireViewer } from "@/server/viewer";

export async function GET(request: Request) {
  try {
    const viewer = await requireViewer();
    const url = new URL(request.url);
    const csv = await exportMasterMetricsCsv(viewer, defaultMetricsRange(url.searchParams.get("from") ?? undefined, url.searchParams.get("to") ?? undefined));
    return new NextResponse(csv, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="worqtra-metrics.csv"',
      },
    });
  } catch (error) {
    const known = actionFailure(error, "The metrics export could not be created.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
