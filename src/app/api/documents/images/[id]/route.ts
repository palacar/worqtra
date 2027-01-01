import { prisma } from "@/lib/db";
import { imageFileResponse } from "@/server/document-images";
import { getViewer } from "@/server/viewer";
import { clientByPortalToken } from "@/server/portal";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const image = await prisma.documentImage.findUnique({ where: { id: (await context.params).id } });
  if (!image) return new Response("Not found", { status: 404 });
  const viewer = await getViewer();
  const token = new URL(request.url).searchParams.get("portal");
  const portal = token ? await clientByPortalToken(token) : null;
  if (viewer?.companyId !== image.companyId && portal?.companyId !== image.companyId) return new Response("Not found", { status: 404 });
  const body = imageFileResponse(image.storageKey);
  if (!body) return new Response("Not found", { status: 404 });
  return new Response(body, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600" } });
}
