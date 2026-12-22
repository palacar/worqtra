import { AuthError } from "@/lib/guards";
import { saveRequest } from "@/server/requests";
import { getViewer } from "@/server/viewer";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (viewer.role === "TECHNICIAN") return Response.json({ error: "Forbidden" }, { status: 403 });
  try {
    const body = await request.json();
    const created = await saveRequest(viewer, body);
    return Response.json({ id: created?.id });
  } catch (error) {
    const status = error instanceof AuthError ? 403 : 400;
    return Response.json({ error: error instanceof AuthError ? error.message : "Could not create that request." }, { status });
  }
}
