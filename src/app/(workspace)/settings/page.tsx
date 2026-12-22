import { EmailTemplatesForm } from "@/components/email-templates-form";
import { SettingsForm } from "@/components/editors";
import { SupportForm } from "@/components/support-form";
import { PageHeader } from "@/components/page-header";
import { effectiveEmailTemplates } from "@/lib/email-templates";
import { money } from "@/lib/format";
import { accessRole } from "@/lib/guards";
import { can } from "@/lib/permissions";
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
  const role = accessRole(viewer);
  const canEditProfile = can(role, "company.settings");
  const canEditTemplates = can(role, "company.emailTemplates");
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-6">
        <PageHeader
          eyebrow="Company"
          title="Settings"
          description={
            canEditProfile
              ? "This name, logo, color, and tax rate show up on estimates, invoices, and PDFs. Email templates fill the quote and invoice send windows."
              : "Edit the quote and invoice email templates used when this company sends documents."
          }
        />
        {canEditProfile ? (
          <div className="rounded-2xl border border-line bg-paper p-5">
            <SettingsForm
              company={{
                ...company,
                defaultTaxPercent: Number(company.defaultTaxPercent),
              }}
            />
          </div>
        ) : null}
        {canEditTemplates ? (
          <div className="rounded-2xl border border-line bg-paper p-5">
            <EmailTemplatesForm templates={effectiveEmailTemplates(company)} />
          </div>
        ) : null}
        <SupportForm companyName={company.name} email={viewer.email || company.email} />
      </div>
      <aside className="space-y-4">
        <div className="rounded-2xl border border-line bg-paper p-5">
          <h2 className="font-serif text-2xl">Worqtra plan</h2>
          <p className="mt-2 text-sm">{plan.name} · {plan.blurb}</p>
          <p className="mt-2 font-serif text-3xl">{money(monthlyCents(company.plan, activeUsers))}</p>
          <p className="text-sm text-stone-500">
            {activeUsers} active people · {company.subscriptionStatus.toLowerCase().replaceAll("_", " ")} · {company.billingMode === "STRIPE" ? "Stripe" : "stub billing"}
          </p>
          <p className="mt-3 text-sm text-stone-600">Plan changes are made by the Worqtra master account. This company cannot change its own subscription.</p>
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
