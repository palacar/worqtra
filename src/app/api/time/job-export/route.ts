import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { jobTimeCsv } from "@/lib/job-time";
import { listJobTime } from "@/server/job-time";
import { requireViewer } from "@/server/viewer";

export async function GET(request: Request) {
  try {
    const viewer = await requireViewer();
    if (viewer.role === "TECHNICIAN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const url = new URL(request.url);
    const from = url.searchParams.get("from") || "";
    const to = url.searchParams.get("to") || "";
    const person = url.searchParams.get("person");
    const rows = await listJobTime(viewer, from, to, person && person !== "all" ? person : undefined);
    return new NextResponse(jobTimeCsv(rows), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="job-time.csv"',
      },
    });
  } catch (error) {
    const known = actionFailure(error, "The job time CSV could not be created.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
