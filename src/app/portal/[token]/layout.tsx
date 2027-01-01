import type { Viewport } from "next";
import { notFound } from "next/navigation";
import { PortalShell } from "@/components/portal-shell";
import { companyIconMetadata } from "@/lib/company-icons";
import { companyLogoSrc } from "@/lib/storage";
import { clientByPortalToken } from "@/server/portal";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const client = await clientByPortalToken(token);
  const company = client?.company.name ?? "Client Portal";
  return {
    title: { absolute: company, template: `%s · ${company}` },
    ...(client ? companyIconMetadata(client.company) : {}),
  };
}

export async function generateViewport({ params }: { params: Promise<{ token: string }> }): Promise<Viewport> {
  const client = await clientByPortalToken((await params).token);
  return { themeColor: client?.company.brandColor || "#334155" };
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
      showQuotes={client.company.portalQuotesVisible}
      showInvoices={client.company.portalInvoicesVisible}
    >
      {children}
    </PortalShell>
  );
}
