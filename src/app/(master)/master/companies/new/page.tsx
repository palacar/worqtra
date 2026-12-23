import { TenantForm } from "@/components/editors";
import { PageHeader } from "@/components/page-header";

export const metadata = { title: "New company" };

export default function NewCompanyPage() {
  return (
    <div className="max-w-xl">
      <PageHeader eyebrow="Worqtra platform" title="Open a company" description="Creates a separate company workspace and its first admin. Use Comped ($0/mo forever) when Worqtra is covering the subscription." />
      <div className="rounded-2xl border border-line bg-paper p-5">
        <TenantForm />
      </div>
    </div>
  );
}
