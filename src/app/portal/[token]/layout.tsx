import { notFound } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { clientByPortalToken } from "@/server/portal";

export default async function PortalLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const client = await clientByPortalToken(token);
  if (!client) notFound();
  return (
    <PortalShell token={token} companyName={client.company.name} clientName={client.name} brandColor={client.company.brandColor}>
      {children}
    </PortalShell>
  );
}
