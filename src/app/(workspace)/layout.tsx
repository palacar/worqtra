import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HtmlLang } from "@/components/html-lang";
import { Shell } from "@/components/shell";
import { SupportModeBanner } from "@/components/support-mode-banner";
import { prisma } from "@/lib/db";
import { money } from "@/lib/format";
import { accessRole } from "@/lib/guards";
import { langOf, messages } from "@/lib/i18n";
import { navFor } from "@/lib/nav";
import { can, permissionForPath, ROLE_LABEL } from "@/lib/permissions";
import { billedMonthlyCents } from "@/lib/billing";
import { requireViewer } from "@/server/viewer";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  const pathname = (await headers()).get("x-pathname") ?? "";
  if ((viewer.role === "MASTER" && !viewer.supportMode) || !viewer.companyId) {
    if (pathname === "/account") {
      return (
        <Shell section="Platform" title="Worqtra" subtitle={ROLE_LABEL.MASTER} userName={viewer.name} nav={navFor("MASTER")}>
          {children}
        </Shell>
      );
    }
    const { firstMasterPath, resolveMasterPermissions } = await import("@/lib/master-permissions");
    redirect(firstMasterPath(viewer.masterPermissions ?? resolveMasterPermissions({ isMasterOwner: viewer.isMasterOwner })));
  }
  const company = await prisma.company.findUnique({ where: { id: viewer.companyId } });
  if (!company) redirect("/login");
  if (pathname !== "/legal/accept") {
    const { companyNeedsLegalAcceptance } = await import("@/server/legal");
    if (await companyNeedsLegalAcceptance(viewer)) redirect("/legal/accept");
  }
  const users = await prisma.user.count({ where: { companyId: company.id, active: true, role: { in: ["ADMIN", "MANAGER", "TECHNICIAN"] } } });
  const role = accessRole(viewer);
  const lang = langOf(viewer);
  const copy = messages(lang);
  const technician = role === "TECHNICIAN";
  let banner: string | null = null;
  if (company.status === "SUSPENDED") {
    banner = technician && lang === "es" ? copy.suspended : "This account is suspended. Reach out to Worqtra.";
  } else if (company.subscriptionStatus === "PAST_DUE") {
    banner = technician
      ? lang === "es"
        ? copy.billingIssue
        : "This workspace has a billing issue. Ask an admin."
      : `The Worqtra subscription is past due. ${company.plan} for ${users} staff users is ${money(billedMonthlyCents(company))} a month.`;
  } else if (company.subscriptionStatus === "CANCELED") {
    banner = technician
      ? lang === "es"
        ? copy.subscriptionCanceled
        : "This workspace subscription is canceled. Ask an admin."
      : "The Worqtra subscription is canceled. The workspace is still open.";
  }

  const shell = (content: React.ReactNode, extraBanner?: string | null) => (
    <>
    <HtmlLang lang={technician ? lang : "en"} />
    <Shell
      section={technician ? copy.workspace : "Workspace"}
      title={company.name}
      subtitle={viewer.supportMode ? "Master support" : technician && lang === "es" ? copy.technician : ROLE_LABEL[viewer.role]}
      userName={viewer.name}
      nav={navFor(role, lang)}
      searchPlaceholder={technician ? copy.searchAssigned : "Search clients, jobs, invoices"}
      language={lang}
      showLanguage={technician}
      accountLabel={technician ? copy.account : "Account"}
      signOutLabel={technician ? copy.signOut : "Sign out"}
      moreLabel={technician ? copy.more : "More"}
      closeLabel={technician ? copy.close : "Close"}
      banner={extraBanner === undefined ? banner : extraBanner}
      topBanner={viewer.supportMode ? <SupportModeBanner companyId={company.id} companyName={company.name} /> : null}
    >
      {content}
    </Shell>
    </>
  );

  const needed = permissionForPath(pathname);
  if (needed && !can(role, needed)) {
    return shell(
      <div className="mx-auto max-w-lg rounded-2xl border border-line bg-paper p-8">
        <h1 className="font-serif text-3xl">{technician && lang === "es" ? copy.outsideRole : "Outside your role"}</h1>
        <p className="mt-2 text-sm text-stone-600">
          {technician && lang === "es"
            ? `${copy.technician} ${copy.outsideRoleHelp}`
            : `${ROLE_LABEL[viewer.role]} accounts don't include this page. Ask an admin if you need it.`}
        </p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm text-copper">
          {technician && lang === "es" ? copy.backToday : "Back to today"}
        </Link>
      </div>,
    );
  }

  return shell(children);
}
