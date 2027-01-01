import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { hasMasterAbility } from "@/lib/guards";
import { firstMasterPath, resolveMasterPermissions } from "@/lib/master-permissions";
import { navFor } from "@/lib/nav";
import { ROLE_LABEL } from "@/lib/permissions";
import { countOpenSupportTickets } from "@/server/support";
import { requireMasterViewer } from "@/server/viewer";

export default async function MasterLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireMasterViewer();
  if (viewer.role !== "MASTER") redirect("/dashboard");
  const permissions = viewer.isMasterOwner ? resolveMasterPermissions({ isMasterOwner: true }) : viewer.masterPermissions ?? resolveMasterPermissions({});
  const openTickets = hasMasterAbility(viewer, "companies") ? await countOpenSupportTickets(viewer) : 0;
  const nav = navFor("MASTER")
    .filter((item) => {
      if (item.href === "/master") return permissions.companies;
      if (item.href === "/master/promos") return permissions.promos;
      if (item.href === "/master/vendors") return permissions.vendors;
      if (item.href === "/master/opportunities") return permissions.workOrders;
      if (item.href === "/master/revenue") return permissions.revenue;
      if (item.href === "/master/metrics") return permissions.metrics;
      if (item.href === "/master/payouts") return permissions.revenue;
      if (item.href === "/master/team") return permissions.manageTeam;
      if (item.href === "/master/support") return permissions.companies;
      if (item.href === "/master/backups") return Boolean(viewer.isMasterOwner);
      if (item.href === "/master/system-health") return permissions.companies;
      return true;
    })
    .map((item) => (item.href === "/master/support" ? { ...item, badge: openTickets || undefined } : item));
  if (nav.length === 0) redirect(firstMasterPath(permissions));
  return (
    <Shell section="Platform" title="Worqtra" subtitle={viewer.isMasterOwner ? "Owner Master admin" : ROLE_LABEL.MASTER} userName={viewer.name} nav={nav}>
      {children}
    </Shell>
  );
}
