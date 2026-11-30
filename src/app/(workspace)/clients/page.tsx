import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { money, oneParam } from "@/lib/format";
import { listClients } from "@/server/clients";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Clients" };

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer();
  const q = oneParam((await searchParams).q);
  const clients = await listClients(viewer, q);
  return (
    <div>
      <PageHeader eyebrow="People" title="Clients" description="Households and properties. Balances add up open invoices." action={{ href: "/clients/new", label: "New client" }} />
      <form className="mb-4">
        <input name="q" defaultValue={q} placeholder="Search name, email, or phone" className="h-10 w-full max-w-md rounded-lg border border-line bg-white px-3 text-sm" />
      </form>
      <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-3">Client</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Properties</th>
              <th className="px-4 py-3 text-right">Open balance</th>
            </tr>
          </thead>
          <tbody>
            {clients.map((client) => {
              const balance = client.invoices.filter((invoice) => invoice.status !== "VOID").reduce((sum, invoice) => sum + invoice.balanceCents, 0);
              return (
                <tr key={client.id} className="border-t border-line">
                  <td className="px-4 py-3">
                    <Link className="font-medium text-copper" href={`/clients/${client.id}`}>
                      {client.name}
                    </Link>
                    <p className="text-stone-500">{client.email}</p>
                  </td>
                  <td className="px-4 py-3">{client.phone}</td>
                  <td className="px-4 py-3">{client.properties.length}</td>
                  <td className="px-4 py-3 text-right">{money(balance)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
