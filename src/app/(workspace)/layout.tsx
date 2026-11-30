import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { prisma } from "@/lib/db";
import { money } from "@/lib/format";
import { navFor } from "@/lib/nav";
import { can, permissionForPath, ROLE_LABEL } from "@/lib/permissions";
import { monthlyCents } from "@/lib/plans";
import { requireViewer } from "@/server/viewer";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  const pathname = (await headers()).get("x-pathname") ?? "";
  if (viewer.role === "MASTER" || !viewer.companyId) {
    if (pathname === "/account") {
      return (
        <Shell section="Platform" title="Fieldline" subtitle={ROLE_LABEL.MASTER} userName={viewer.name} nav={navFor("MASTER")}>
          {children}
        </Shell>
      );
    }
    redirect("/master");
  }
  const company = await prisma.company.findUnique({ where: { id: viewer.companyId } });
  if (!company) redirect("/login");
  const users = await prisma.user.count({ where: { companyId: company.id, active: true } });
  let banner: string | null = null;
  if (company.subscriptionStatus === "PAST_DUE") {
    banner = `The Fieldline subscription is past due. ${company.plan} for ${users} people is ${money(monthlyCents(company.plan, users))} a month.`;
  } else if (company.subscriptionStatus === "CANCELED") {
    banner = "The Fieldline subscription is canceled. The workspace is still open.";
  }

  const shell = (content: React.ReactNode, extraBanner?: string | null) => (
    <Shell
      section="Workspace"
      title={company.name}
      subtitle={ROLE_LABEL[viewer.role]}
      userName={viewer.name}
      nav={navFor(viewer.role)}
      banner={extraBanner === undefined ? banner : extraBanner}
    >
      {content}
    </Shell>
  );

  if (company.status === "SUSPENDED" && pathname !== "/account") {
    return shell(
      <div className="mx-auto max-w-lg rounded-2xl border border-line bg-paper p-8">
        <h1 className="font-serif text-3xl">Workspace suspended</h1>
        <p className="mt-2 text-sm text-stone-600">
          Fieldline has paused {company.name}. You can still open your account, but jobs, invoices, and the schedule are frozen.
        </p>
        <Link href="/account" className="mt-4 inline-block text-sm text-copper">
          Account settings
        </Link>
      </div>,
      "This company is suspended.",
    );
  }

  const needed = permissionForPath(pathname);
  if (needed && !can(viewer.role, needed)) {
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
