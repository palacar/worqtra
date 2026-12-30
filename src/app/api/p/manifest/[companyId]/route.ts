import { prisma } from "@/lib/db";
import { companyIconPath } from "@/lib/company-icons";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ companyId: string }> }) {
  const { companyId } = await context.params;
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, name: true, brandColor: true, status: true },
  });
  if (!company || company.status !== "ACTIVE") return new Response("Not found", { status: 404 });
  const manifest = {
    name: company.name,
    short_name: company.name,
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: company.brandColor || "#334155",
    icons: [
      { src: companyIconPath(company.id, 192), sizes: "192x192", type: "image/png" },
      { src: companyIconPath(company.id, 512), sizes: "512x512", type: "image/png" },
    ],
  };
  return Response.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json",
      "Cache-Control": "public, max-age=300",
    },
  });
}
