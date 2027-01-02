import { pdfFileResponse } from "@/lib/pdf-response";
import { estimatePdfForToken } from "@/server/pdf-docs";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ token: string }> }) {
  const pdf = await estimatePdfForToken((await context.params).token);
  if (!pdf) return new Response("Not found", { status: 404 });
  return pdfFileResponse(request, pdf, "quote.pdf");
}
