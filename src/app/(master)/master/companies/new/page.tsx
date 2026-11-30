import { TenantForm } from "@/components/editors";
import { PageHeader } from "@/components/page-header";

export const metadata = { title: "New company" };

export default function NewCompanyPage() {
  return (
    <div className="max-w-xl">
      <PageHeader eyebrow="Platform" title="Open a company" description="Creates the tenant and its first admin. The trial is recorded in stub mode until you activate billing." />
      <div className="rounded-2xl border border-line bg-paper p-5">
        <TenantForm />
      </div>
    </div>
  );
}
