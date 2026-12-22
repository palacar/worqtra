import { redirect } from "next/navigation";
import { readPortalSessionCookie } from "@/lib/portal-session";
import { clientFromPortalSession } from "@/server/portal-auth";

export default async function PortalHomePage() {
  const client = await clientFromPortalSession(await readPortalSessionCookie());
  if (!client) redirect("/portal/login");
  redirect(`/portal/${client.portalToken}`);
}
