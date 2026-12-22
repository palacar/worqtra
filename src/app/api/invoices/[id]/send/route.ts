import { handleSendRoute } from "@/server/send-route";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleSendRoute(request, "invoice", (await context.params).id);
}
