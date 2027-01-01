import { AccountForm } from "@/components/editors";
import { NotificationSettings } from "@/components/notification-settings";
import { parseNotificationPrefs } from "@/lib/notification-prefs";
import { LanguageToggle } from "@/components/language-toggle";
import { PageHeader } from "@/components/page-header";
import { prisma } from "@/lib/db";
import { langOf, messages } from "@/lib/i18n";
import { requireViewer } from "@/server/viewer";
import { AccountSecurity } from "@/components/account-security";

export async function generateMetadata() {
  const viewer = await requireViewer();
  const lang = viewer.role === "TECHNICIAN" ? langOf(viewer) : "en";
  return { title: messages(lang).accountTitle };
}

export default async function AccountPage() {
  const viewer = await requireViewer();
  const user = await prisma.user.findUnique({ where: { id: viewer.userId } });
  if (!user) return null;
  const lang = langOf(viewer);
  const copy = messages(viewer.role === "TECHNICIAN" ? lang : "en");
  return (
    <div className="max-w-lg">
      <PageHeader eyebrow={copy.you} title={copy.accountTitle} description={user.email} />
      <div className="mb-4 rounded-2xl border border-line bg-paper p-5">
        <h2 className="font-serif text-2xl">{copy.language}</h2>
        <p className="mt-1 text-sm text-stone-600">{copy.languageHelp}</p>
        <div className="mt-3">
          <LanguageToggle language={lang} tone="light" />
        </div>
      </div>
      <div className="mb-4 rounded-2xl border border-line bg-paper p-5">
        <h2 className="font-serif text-2xl">{copy.notifications}</h2>
        <div className="mt-3">
          <NotificationSettings
            prefs={parseNotificationPrefs(user.notificationPrefs, user.role)}
            vapidPublicKey={process.env.VAPID_PUBLIC_KEY || ""}
            technician={viewer.role === "TECHNICIAN"}
          />
        </div>
      </div>
      <div className="rounded-2xl border border-line bg-paper p-5">
        <AccountForm
          name={user.name}
          phone={user.phone}
          labels={
            viewer.role === "TECHNICIAN"
              ? {
                  name: copy.name,
                  phone: copy.phone,
                  currentPassword: copy.currentPassword,
                  newPassword: copy.newPassword,
                  saveAccount: copy.saveAccount,
                  saved: copy.saved,
                }
              : undefined
          }
        />
      </div>
      <AccountSecurity totpEnabled={user.totpEnabled} canUseTotp={viewer.role === "ADMIN" || viewer.role === "MASTER"} />
    </div>
  );
}
