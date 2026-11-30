import { SettingsForm } from "@/components/editors";
import { PageHeader } from "@/components/page-header";
import { money } from "@/lib/format";
import { PLANS, monthlyCents } from "@/lib/plans";
import { readUploadDataUrl } from "@/lib/storage";
import { getSettings } from "@/server/settings";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const viewer = await requireViewer();
  const { company, activeUsers } = await getSettings(viewer);
  if (!company) return null;
  const plan = PLANS[company.plan];
  const logo = readUploadDataUrl(company.logoPath);
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div>
        <PageHeader eyebrow="Company" title="Settings" description="This name, logo, color, and tax rate show up on estimates, invoices, and PDFs." />
        <div className="rounded-2xl border border-line bg-paper p-5">
          <SettingsForm
            company={{
              ...company,
              defaultTaxPercent: Number(company.defaultTaxPercent),
            }}
          />
        </div>
      </div>
      <aside className="space-y-4">
        <div className="rounded-2xl border border-line bg-paper p-5">
          <h2 className="font-serif text-2xl">Fieldline plan</h2>
          <p className="mt-2 text-sm">{plan.name} · {plan.blurb}</p>
          <p className="mt-2 font-serif text-3xl">{money(monthlyCents(company.plan, activeUsers))}</p>
          <p className="text-sm text-stone-500">
            {activeUsers} active people · {company.subscriptionStatus.toLowerCase().replaceAll("_", " ")} · {company.billingMode === "STRIPE" ? "Stripe" : "stub billing"}
          </p>
          <p className="mt-3 text-sm text-stone-600">Plan changes are made by the Fieldline master account. This company cannot change its own subscription.</p>
        </div>
        {logo ? (
          <div className="rounded-2xl border border-line bg-paper p-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo} alt="" className="h-16 w-auto" />
          </div>
        ) : null}
      </aside>
    </div>
  );
}
