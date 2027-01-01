import QRCode from "qrcode";
import { getPublicForm } from "@/server/forms";
import { appBaseUrl } from "@/server/url";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const form = await getPublicForm((await context.params).id);
  if (!form) return new Response("Not found", { status: 404 });
  const url = `${await appBaseUrl()}/p/forms/${form.id}`;
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, width: 180 });
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml" } });
}
