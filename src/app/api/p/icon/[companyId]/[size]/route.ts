import { prisma } from "@/lib/db";
import { COMPANY_ICON_SIZES, renderCompanyIcon } from "@/lib/company-icons";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ companyId: string; size: string }> }) {
  const { companyId, size: rawSize } = await context.params;
  const size = Number(rawSize);
  if (!COMPANY_ICON_SIZES.includes(size as (typeof COMPANY_ICON_SIZES)[number])) {
    return new Response("Not found", { status: 404 });
  }
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { name: true, brandColor: true, logoPath: true, status: true },
  });
  if (!company || company.status !== "ACTIVE") return new Response("Not found", { status: 404 });
  const body = await renderCompanyIcon(company, size);
  return new Response(body, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=300",
    },
  });
}
