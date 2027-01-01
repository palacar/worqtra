import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { formatWhen } from "@/lib/dates";
import { money } from "@/lib/format";
import { listTenants } from "@/server/master";
import { requireMasterViewer } from "@/server/viewer";

export const metadata = { title: "Companies" };

export default async function MasterPage() {
  const viewer = await requireMasterViewer("companies");
  const tenants = await listTenants(viewer);
  const mrr = tenants.filter((tenant) => tenant.subscriptionStatus === "ACTIVE" || tenant.subscriptionStatus === "TRIALING").reduce((sum, tenant) => sum + (tenant.subscriptionStatus === "ACTIVE" ? tenant.monthlyCents : 0), 0);
  const pastDue = tenants.filter((tenant) => tenant.subscriptionStatus === "PAST_DUE").length;
  return (
    <div>
      <PageHeader eyebrow="Worqtra platform" title="Companies" description="Worqtra operates the platform. Each company is a separate isolated workspace. This screen is subscription status only." action={{ href: "/master/companies/new", label: "New company" }} />
      <p className="mb-4 text-sm text-stone-600">
        Legal: <a className="text-copper" href="/terms">Terms</a>
        {" · "}
        <a className="text-copper" href="/privacy">Privacy</a>
        {" · "}
        <a className="text-copper" href="/data-processing">Data agreement</a>
      </p>
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-line bg-paper p-4">
          <p className="text-xs uppercase tracking-wide text-stone-500">Companies</p>
          <p className="font-serif text-3xl">{tenants.length}</p>
        </div>
        <div className="rounded-2xl border border-line bg-paper p-4">
          <p className="text-xs uppercase tracking-wide text-stone-500">Active MRR</p>
          <p className="font-serif text-3xl">{money(mrr)}</p>
        </div>
        <div className="rounded-2xl border border-line bg-paper p-4">
          <p className="text-xs uppercase tracking-wide text-stone-500">Past due</p>
          <p className="font-serif text-3xl">{pastDue}</p>
        </div>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-3">Company</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">People</th>
              <th className="px-4 py-3">Access</th>
              <th className="px-4 py-3">Subscription</th>
              <th className="px-4 py-3 text-right">Monthly</th>
            </tr>
          </thead>
          <tbody>
            {tenants.map((tenant) => (
              <tr key={tenant.id} className="border-t border-line">
                <td className="px-4 py-3">
                  <Link className="font-medium text-copper" href={`/master/companies/${tenant.id}`}>
                    {tenant.name}
                  </Link>
                  <p className="text-xs text-stone-500">{tenant.email}</p>
                </td>
                <td className="px-4 py-3">{tenant.plan}</td>
                <td className="px-4 py-3">{tenant.activeUsers}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={tenant.status} />
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={tenant.subscriptionStatus} />
                  <p className="text-xs text-stone-500">{tenant.billingMode}</p>
                </td>
                <td className="px-4 py-3 text-right">
                  {tenant.comped ? "Comped · $0/mo" : money(tenant.monthlyCents)}
                  {tenant.promoEndsAt ? <p className="text-xs text-stone-500">Promo ends {formatWhen(tenant.promoEndsAt)}</p> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
