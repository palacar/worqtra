import { EmailTemplatesForm } from "@/components/email-templates-form";
import { InvoicePaymentSettings } from "@/components/invoice-payment-settings";
import { stripeConfigured } from "@/lib/stripe";
import { LogoForm } from "@/components/logo-form";
import { VendorSettings } from "@/components/vendor-settings";
import { PayoutAccountSettings } from "@/components/payout-account-settings";
import { AppointmentSettings } from "@/components/appointment-settings";
import { ClockLocationSettings } from "@/components/clock-location-settings";
import { JobCheckInSettings } from "@/components/job-checkin-settings";
import { ClientCommSettings } from "@/components/client-comm-settings";
import { ClientPortalSettings } from "@/components/client-portal-settings";
import { DocumentPrefixSettings } from "@/components/document-prefix-settings";
import { PaymentTermsSettings } from "@/components/payment-terms-settings";
import { companyCommDefaults } from "@/lib/client-identity";
import { payoutAccountView } from "@/server/payout-accounts";
import { vendorDisplayStatus } from "@/lib/vendor";
import { SettingsForm } from "@/components/editors";
import { SupportForm } from "@/components/support-form";
import { PageHeader } from "@/components/page-header";
import { SettingsNav } from "@/components/settings-nav";
import { effectiveEmailTemplates } from "@/lib/email-templates";
import { money } from "@/lib/format";
import { accessRole } from "@/lib/guards";
import { langOf, messages } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import { billedMonthlyCents, billingLabel } from "@/lib/billing";
import { PLANS } from "@/lib/plans";
import { companyLogoSrc } from "@/lib/storage";
import { getSettings } from "@/server/settings";
import { requireViewer } from "@/server/viewer";
import { DocumentFieldSettings } from "@/components/document-field-settings";
import { prisma } from "@/lib/db";

export async function generateMetadata() {
  const viewer = await requireViewer();
  if (viewer.role === "TECHNICIAN") return { title: messages(langOf(viewer)).supportTitle };
  return { title: "Settings" };
}

export default async function SettingsPage() {
  const viewer = await requireViewer();
  const settings = await getSettings(viewer);
  if (!settings.company) return null;
  if (settings.technician) {
    const copy = messages(langOf(viewer));
    return (
      <div className="space-y-6">
        <PageHeader eyebrow={copy.support} title={copy.supportTitle} description={copy.supportSubtitle} />
        <SupportForm companyName={settings.company.name} email={viewer.email || settings.company.email} copy={copy} />
      </div>
    );
  }
  const { company, activeUsers } = settings;
  const plan = PLANS[company.plan];
  const logo = companyLogoSrc(company);
  const role = accessRole(viewer);
  const canEditProfile = can(role, "company.settings");
  const canEditLogo = can(role, "company.logo") || canEditProfile;
  const canEditTemplates = can(role, "company.emailTemplates");
  const spanish = langOf(viewer) === "es";
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-6">
        <SettingsNav current="settings" showTeam={can(role, "team.manage")} spanish={spanish} />
        <PageHeader
          eyebrow="Company"
          title={spanish ? "Configuración" : "Settings"}
          description={
            canEditProfile
              ? "This name, logo, color, and tax rate show up on estimates, invoices, and PDFs. Email templates fill the quote and invoice send windows."
              : canEditLogo
                ? "Upload, replace, or remove the company logo, and edit the quote and invoice email templates."
                : "Edit the quote and invoice email templates used when this company sends documents."
          }
        />
        {canEditProfile ? (
          <div className="rounded-2xl border border-line bg-paper p-5">
            <SettingsForm
              company={{
                name: company.name,
                email: company.email,
                phone: company.phone,
                website: company.website,
                addressLine: company.addressLine,
                city: company.city,
                state: company.state,
                postalCode: company.postalCode,
                brandColor: company.brandColor,
                defaultTaxPercent: Number(company.defaultTaxPercent),
                estimateTerms: company.estimateTerms,
                invoiceTerms: company.invoiceTerms,
              }}
            />
          </div>
        ) : null}
        {canEditLogo ? (
          <div className="rounded-2xl border border-line bg-paper p-5">
            <LogoForm logoUrl={logo} companyName={company.name} />
          </div>
        ) : null}
        {role === "ADMIN" ? (
          <div className="rounded-2xl border border-line bg-paper p-5">
            <DocumentFieldSettings
              fields={(await prisma.documentFieldDef.findMany({ where: { companyId: company.id, documentId: null }, orderBy: { sortOrder: "asc" } })).map((field) => ({
                id: field.id,
                label: field.label,
                appliesTo: field.appliesTo,
              }))}
            />
          </div>
        ) : null}
        {canEditTemplates ? (
          <div className="rounded-2xl border border-line bg-paper p-5">
            <EmailTemplatesForm templates={effectiveEmailTemplates(company)} />
          </div>
        ) : null}
        {role === "ADMIN" || role === "MANAGER" ? (
          <div className="rounded-2xl border border-line bg-paper p-5">
            <InvoicePaymentSettings
              stripeConfigured={stripeConfigured()}
              company={{
                paypalLink: company.paypalLink,
                venmoHandle: company.venmoHandle,
                cashAppTag: company.cashAppTag,
                zelleInfo: company.zelleInfo,
                paymentInstructions: company.paymentInstructions,
                stripeConnectStatus: company.stripeConnectStatus,
                stripeConnectChargesEnabled: company.stripeConnectChargesEnabled,
                acceptCash: company.acceptCash,
                acceptCheck: company.acceptCheck,
                checkPayableTo: company.checkPayableTo,
              }}
            />
          </div>
        ) : null}
        {role === "ADMIN" ? (
          <div className="rounded-2xl border border-line bg-paper p-5">
            <ClockLocationSettings requireClockLocation={company.requireClockLocation} />
          </div>
        ) : null}
        {role === "ADMIN" ? (
          <div className="rounded-2xl border border-line bg-paper p-5">
            <JobCheckInSettings requireClockInBeforeJobCheckIn={company.requireClockInBeforeJobCheckIn} />
          </div>
        ) : null}
        {role === "ADMIN" ? (
          <div className="rounded-2xl border border-line bg-paper p-5">
            <ClientCommSettings defaults={companyCommDefaults(company)} />
          </div>
        ) : null}
        {role === "ADMIN" || role === "MANAGER" ? (
          <div className="rounded-2xl border border-line bg-paper p-5">
            <ClientPortalSettings
              settings={{
                portalQuotesVisible: company.portalQuotesVisible,
                portalInvoicesVisible: company.portalInvoicesVisible,
                requireClientSignatures: company.requireClientSignatures,
                clientsCanRequestChanges: company.clientsCanRequestChanges,
              }}
            />
          </div>
        ) : null}
        {role === "ADMIN" ? (
          <div className="rounded-2xl border border-line bg-paper p-5">
            <PaymentTermsSettings value={company.defaultPaymentTerms} />
          </div>
        ) : null}
        {role === "ADMIN" ? (
          <div className="rounded-2xl border border-line bg-paper p-5">
            <DocumentPrefixSettings
              prefixes={{
                estimatePrefix: company.estimatePrefix,
                invoicePrefix: company.invoicePrefix,
                jobPrefix: company.jobPrefix,
              }}
            />
          </div>
        ) : null}
        {role === "ADMIN" || role === "MANAGER" ? (
          <div className="rounded-2xl border border-line bg-paper p-5">
            <AppointmentSettings
              company={{
                reminderOffsets: company.reminderOffsets ?? [24],
                autoEmailScheduled: company.autoEmailScheduled,
                autoEmailRescheduled: company.autoEmailRescheduled,
                autoEmailCanceled: company.autoEmailCanceled,
                clientReminderHours: company.clientReminderHours,
              }}
            />
          </div>
        ) : null}
        {role === "ADMIN" || role === "MANAGER" ? (
          <div className="rounded-2xl border border-line bg-paper p-5">
            <VendorSettings
              companyId={company.id}
              profile={{
                workNetworkOptIn: company.workNetworkOptIn,
                displayStatus: vendorDisplayStatus(company),
                vendorReviewNote: company.vendorReviewNote,
                vendorTrades: company.vendorTrades,
                vendorStates: company.vendorStates,
                vendorCities: company.vendorCities,
                w9FileName: company.w9FileName,
                coiFileName: company.coiFileName,
                coiExpiresAt: company.coiExpiresAt ? company.coiExpiresAt.toISOString() : null,
              }}
            />
            <PayoutAccountSettings account={payoutAccountView(company)} />
          </div>
        ) : null}
        <SupportForm companyName={company.name} email={viewer.email || company.email} />
      </div>
      <aside className="space-y-4">
        <div className="rounded-2xl border border-line bg-paper p-5">
          <h2 className="font-serif text-2xl">Worqtra plan</h2>
          <p className="mt-2 text-sm">{plan.name} · {plan.blurb}</p>
          <p className="mt-2 font-serif text-3xl">{company.comped ? "Comped · $0/mo" : money(billedMonthlyCents(company))}</p>
          <p className="text-sm text-stone-500">
            {billingLabel(company)} · {activeUsers} of {plan.maxUsers} staff users · {company.subscriptionStatus.toLowerCase().replaceAll("_", " ")} · {company.billingMode === "STRIPE" ? "Stripe" : "stub billing"}
          </p>
          <p className="mt-3 text-sm text-stone-600">Clients never count as users. Plan changes are made by the Worqtra master account. This company cannot change its own subscription.</p>
        </div>
        {logo && !canEditLogo ? (
          <div className="rounded-2xl border border-line bg-paper p-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo} alt={company.name} className="h-16 w-auto object-contain" />
          </div>
        ) : null}
      </aside>
    </div>
  );
}
