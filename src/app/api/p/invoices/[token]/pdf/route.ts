import { invoicePdfForToken } from "@/server/pdf-docs";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const pdf = await invoicePdfForToken((await context.params).token);
  if (!pdf) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline; filename=invoice.pdf" },
  });
}
