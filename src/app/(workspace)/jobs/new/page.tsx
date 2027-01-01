import { JobForm } from "@/components/editors";
import { PageHeader } from "@/components/page-header";
import { SuspendedCreateNotice } from "@/components/suspended-create-notice";
import { oneParam } from "@/lib/format";
import { clientOptions } from "@/server/clients";
import { listPricebook } from "@/server/pricebook";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "New job" };

export default async function NewJobPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer();
  const clientId = oneParam((await searchParams).client) || "";
  const clients = await clientOptions(viewer);
  const pricebookItems = await listPricebook(viewer);
  if (await createsBlocked(viewer)) {
    return (
      <div className="max-w-xl">
        <PageHeader eyebrow="Jobs" title="New job" />
        <SuspendedCreateNotice />
      </div>
    );
  }
  return (
    <div className="max-w-xl">
      <PageHeader eyebrow="Jobs" title="New job" description="Start a job without waiting for a quote. Pick a client, or create one without leaving this form." />
      <div className="rounded-2xl border border-line bg-paper p-5">
        <JobForm
          initialClientId={clientId}
          pricebookItems={pricebookItems.filter((item) => !item.archived).map((item) => ({ id: item.id, name: item.name, description: item.description, unitPriceCents: item.unitPriceCents, taxable: item.taxable }))}
          clients={clients.map((client) => ({
            id: client.id,
            name: client.name,
            companyName: client.companyName,
            email: client.email,
            phone: client.phone,
            properties: client.properties.map((property) => ({
              id: property.id,
              label: property.label,
              line1: property.line1,
              city: property.city,
              state: property.state,
              postalCode: property.postalCode,
            })),
          }))}
        />
      </div>
    </div>
  );
}
