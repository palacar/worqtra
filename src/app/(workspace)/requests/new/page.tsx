import { RequestForm } from "@/components/editors";
import { PageHeader } from "@/components/page-header";
import { oneParam } from "@/lib/format";
import { clientOptions } from "@/server/clients";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";
import { SuspendedCreateNotice } from "@/components/suspended-create-notice";

export const metadata = { title: "New request" };

export default async function NewRequestPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer();
  const clients = await clientOptions(viewer);
  const clientId = oneParam((await searchParams).client) || "";
  if (await createsBlocked(viewer)) {
    return (
      <div className="max-w-xl">
        <PageHeader eyebrow="Requests" title="New request" />
        <SuspendedCreateNotice />
      </div>
    );
  }
  return (
    <div className="max-w-xl">
      <PageHeader eyebrow="Requests" title="New request" />
      <div className="rounded-2xl border border-line bg-paper p-5">
        <RequestForm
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
          initial={clientId ? { id: "", clientId, propertyId: null, title: "", description: "", preferredDate: "", status: "NEW" } : undefined}
        />
      </div>
    </div>
  );
}
