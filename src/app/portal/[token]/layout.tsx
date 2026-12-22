import { notFound } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { companyLogoSrc } from "@/lib/storage";
import { clientByPortalToken } from "@/server/portal";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const client = await clientByPortalToken(token);
  const company = client?.company.name ?? "Client Portal";
  return { title: { absolute: company, template: `%s · ${company}` } };
}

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
    <PortalShell
      token={token}
      companyName={client.company.name}
      clientName={client.name}
      brandColor={client.company.brandColor}
      logoUrl={companyLogoSrc(client.company)}
    >
      {children}
    </PortalShell>
  );
}
