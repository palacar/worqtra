import { getViewer } from "@/server/viewer";
import { searchWorkspace } from "@/server/search";

export async function GET(request: Request) {
  const viewer = await getViewer();
  if (!viewer) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const query = new URL(request.url).searchParams.get("q") ?? "";
  const result = await searchWorkspace(viewer, query);
  return Response.json(result);
}
