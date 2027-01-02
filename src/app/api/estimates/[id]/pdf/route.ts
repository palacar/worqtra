import { pdfFileResponse } from "@/lib/pdf-response";
import { estimatePdfForViewer } from "@/server/pdf-docs";
import { requireViewer } from "@/server/viewer";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  if (viewer.role === "TECHNICIAN") return new Response("Forbidden", { status: 403 });
  const pdf = await estimatePdfForViewer(viewer, (await context.params).id);
  if (!pdf) return new Response("Not found", { status: 404 });
  return pdfFileResponse(request, pdf, "quote.pdf");
}
