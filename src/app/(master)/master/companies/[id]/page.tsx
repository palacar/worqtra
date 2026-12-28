import { notFound } from "next/navigation";
import { BillingControls } from "@/components/editors";
import { MasterCompanyActions } from "@/components/master-company-actions";
import { StatusBadge } from "@/components/status-badge";
import { formatWhen } from "@/lib/dates";
import { billingLabel } from "@/lib/billing";
import { money } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/permissions";
import { getTenant } from "@/server/master";
import { hasMasterAbility } from "@/lib/guards";
import { requireMasterViewer } from "@/server/viewer";

export const metadata = { title: "Company billing" };

export default async function TenantPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireMasterViewer("companies");
  const company = await getTenant(viewer, (await params).id);
  if (!company) notFound();
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div>
        <p className="text-xs uppercase tracking-[0.16em] text-copper">{company.slug}</p>
        <h1 className="font-serif text-4xl">{company.name}</h1>
        <p className="mt-2 text-sm text-stone-600">
          {company.email} · {company.city} {company.state}
        </p>
        <div className="mt-3 flex gap-2">
          <StatusBadge status={company.status} />
          <StatusBadge status={company.subscriptionStatus} />
        </div>
        <p className="mt-4 font-serif text-3xl">{company.comped ? "Comped · $0/mo" : `${money(company.monthlyCents)} / month`}</p>
        <p className="text-sm text-stone-500">
          {company.plan} · {billingLabel(company)} · {company.activeUsers} staff users · clients never count · {company.billingMode === "STRIPE" ? "Stripe" : "Stub, no card charged"}
          {company.stripeConfigured ? "" : ". Stripe keys are not set."}
        </p>
        <h2 className="mt-8 font-serif text-2xl">People</h2>
        <ul className="mt-2 divide-y divide-line rounded-2xl border border-line bg-paper">
          {company.users.map((user) => (
            <li key={user.id} className="flex items-center justify-between px-4 py-3 text-sm">
              <span>
                {user.name}
                <span className="block text-xs text-stone-500">{user.email}</span>
              </span>
              <span>
                {ROLE_LABEL[user.role]} · {user.active ? "active" : "inactive"}
              </span>
            </li>
          ))}
        </ul>
        <h2 className="mt-8 font-serif text-2xl">Billing history</h2>
        <ul className="mt-2 space-y-2 text-sm">
          {company.billingEvents.map((event) => (
            <li key={event.id}>
              <span className="text-stone-500">{formatWhen(event.createdAt, true)} · </span>
              {event.message}
            </li>
          ))}
        </ul>
      </div>
      <aside className="space-y-4">
        <div className="rounded-2xl border border-line bg-paper p-5">
          <h2 className="mb-3 font-serif text-2xl">Subscription</h2>
          <BillingControls
            companyId={company.id}
            plan={company.plan}
            status={company.subscriptionStatus}
            suspended={company.status === "SUSPENDED"}
            comped={company.comped}
            hasPromo={Boolean(company.promoCodeId && !company.promoRevokedAt)}
          />
        </div>
        <MasterCompanyActions companyId={company.id} companyName={company.name} canSupport={hasMasterAbility(viewer, "supportMode")} />
      </aside>
    </div>
  );
}
