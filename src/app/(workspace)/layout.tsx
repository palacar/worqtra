import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { SupportModeBanner } from "@/components/support-mode-banner";
import { prisma } from "@/lib/db";
import { money } from "@/lib/format";
import { accessRole } from "@/lib/guards";
import { navFor } from "@/lib/nav";
import { can, permissionForPath, ROLE_LABEL } from "@/lib/permissions";
import { monthlyCents } from "@/lib/plans";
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
    redirect("/master");
  }
  const company = await prisma.company.findUnique({ where: { id: viewer.companyId } });
  if (!company) redirect("/login");
  const users = await prisma.user.count({ where: { companyId: company.id, active: true } });
  const role = accessRole(viewer);
  let banner: string | null = null;
  if (company.status === "SUSPENDED") {
    banner = "This account is suspended. Reach out to Worqtra.";
  } else if (company.subscriptionStatus === "PAST_DUE") {
    banner =
      role === "TECHNICIAN"
        ? "This workspace has a billing issue. Ask an admin."
        : `The Worqtra subscription is past due. ${company.plan} for ${users} people is ${money(monthlyCents(company.plan, users))} a month.`;
  } else if (company.subscriptionStatus === "CANCELED") {
    banner = role === "TECHNICIAN" ? "This workspace subscription is canceled. Ask an admin." : "The Worqtra subscription is canceled. The workspace is still open.";
  }

  const shell = (content: React.ReactNode, extraBanner?: string | null) => (
    <Shell
      section="Workspace"
      title={company.name}
      subtitle={viewer.supportMode ? "Master support" : ROLE_LABEL[viewer.role]}
      userName={viewer.name}
      nav={navFor(role)}
      searchPlaceholder={role === "TECHNICIAN" ? "Search assigned jobs..." : "Search clients, jobs, invoices"}
      banner={extraBanner === undefined ? banner : extraBanner}
      topBanner={viewer.supportMode ? <SupportModeBanner companyId={company.id} companyName={company.name} /> : null}
    >
      {content}
    </Shell>
  );

  const needed = permissionForPath(pathname);
  if (needed && !can(role, needed)) {
    return shell(
      <div className="mx-auto max-w-lg rounded-2xl border border-line bg-paper p-8">
        <h1 className="font-serif text-3xl">Outside your role</h1>
        <p className="mt-2 text-sm text-stone-600">
          {ROLE_LABEL[viewer.role]} accounts don&apos;t include this page. Ask an admin if you need it.
        </p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm text-copper">
          Back to today
        </Link>
      </div>,
    );
  }

  return shell(children);
}
