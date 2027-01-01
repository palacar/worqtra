import { NextResponse } from "next/server";
import { actionFailure } from "@/server/errors";
import { listTimeEntries } from "@/server/time";
import { timesheetCsv } from "@/lib/timesheet-hours";
import { requireViewer } from "@/server/viewer";

export async function GET(request: Request) {
  try {
    const viewer = await requireViewer();
    if (viewer.role === "TECHNICIAN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const url = new URL(request.url);
    const from = url.searchParams.get("from") || "";
    const to = url.searchParams.get("to") || "";
    const person = url.searchParams.get("person");
    const entries = await listTimeEntries(viewer, from, to, person && person !== "all" ? person : undefined);
    const csv = timesheetCsv(
      entries.map((entry) => ({
        userName: entry.user.name,
        clockIn: entry.clockIn,
        clockOut: entry.clockOut,
        jobLabel: entry.job ? `${entry.job.number} ${entry.job.title}` : "General shift",
        status: entry.status,
        notes: entry.notes,
      })),
    );
    return new NextResponse(csv, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="timesheets.csv"',
      },
    });
  } catch (error) {
    const known = actionFailure(error, "The timesheet CSV could not be created.");
    return NextResponse.json({ error: known.error }, { status: known.status });
  }
}
