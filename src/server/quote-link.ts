import { prisma } from "@/lib/db";
import { AuthError, assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { ensureClientPortalToken } from "@/server/clients";
import { requireActiveCompany } from "@/server/scope";
import { appBaseUrl } from "@/server/url";

export async function shareEstimateLink(viewer: Viewer, estimateId: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "estimates.write");
  await requireActiveCompany(companyId, viewer);
  const estimate = await prisma.estimate.findFirst({ where: { id: estimateId, companyId } });
  if (!estimate) throw new AuthError("That quote is not in your company.");
  if (estimate.status === "DECLINED") throw new AuthError("A declined quote cannot be shared.");
  const client = await ensureClientPortalToken(estimate.clientId, companyId);
  if (!client?.portalToken) throw new AuthError("This client does not have a portal link yet.");
  if (estimate.status === "DRAFT") {
    await prisma.estimate.update({
      where: { id: estimate.id },
      data: { status: "SENT", sentAt: estimate.sentAt ?? new Date() },
    });
  }
  const baseUrl = await appBaseUrl();
  return { link: `${baseUrl}/portal/${client.portalToken}/quotes/${estimate.id}` };
}
