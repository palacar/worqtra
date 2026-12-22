import { AuthError } from "@/lib/guards";
import { deleteTimeEntry, updateTimeEntry } from "@/server/time";
import { getViewer } from "@/server/viewer";

export const runtime = "nodejs";

function fail(error: unknown) {
  if (error instanceof AuthError) {
    const status = error.message.includes("Technicians cannot") ? 403 : 404;
    return Response.json({ error: error.message }, { status });
  }
  return Response.json({ error: "Could not update that timesheet." }, { status: 400 });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (viewer.role === "TECHNICIAN") return Response.json({ error: "Forbidden" }, { status: 403 });
  try {
    const body = (await request.json()) as { clockIn?: string; clockOut?: string | null; notes?: string; jobId?: string | null };
    const { id } = await context.params;
    await updateTimeEntry(viewer, id, {
      clockIn: body.clockIn ? new Date(body.clockIn) : undefined,
      clockOut: body.clockOut === undefined ? undefined : body.clockOut ? new Date(body.clockOut) : null,
      notes: body.notes,
      jobId: body.jobId,
    });
    return Response.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (viewer.role === "TECHNICIAN") return Response.json({ error: "Forbidden" }, { status: 403 });
  try {
    await deleteTimeEntry(viewer, (await context.params).id);
    return Response.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
