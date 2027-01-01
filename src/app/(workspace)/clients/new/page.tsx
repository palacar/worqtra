import { ClientForm } from "@/components/client-form";
import { PageHeader } from "@/components/page-header";
import { companyCommDefaults } from "@/lib/client-identity";
import { prisma } from "@/lib/db";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "New client" };

export default async function NewClientPage() {
  const viewer = await requireViewer();
  const company = viewer.companyId ? await prisma.company.findUnique({ where: { id: viewer.companyId } }) : null;
  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Clients" title="New client" />
      <div className="rounded-2xl border border-line bg-paper p-5">
        <ClientForm defaults={companyCommDefaults(company ?? {})} />
      </div>
    </div>
  );
}
