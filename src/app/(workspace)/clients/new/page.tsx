import { ClientForm } from "@/components/editors";
import { PageHeader } from "@/components/page-header";

export const metadata = { title: "New client" };

export default function NewClientPage() {
  return (
    <div className="max-w-xl">
      <PageHeader eyebrow="Clients" title="New client" />
      <div className="rounded-2xl border border-line bg-paper p-5">
        <ClientForm />
      </div>
    </div>
  );
}
