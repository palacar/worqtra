import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { navFor } from "@/lib/nav";
import { ROLE_LABEL } from "@/lib/permissions";
import { countOpenSupportTickets } from "@/server/support";
import { requireViewer } from "@/server/viewer";

export default async function MasterLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  if (viewer.role !== "MASTER") redirect("/dashboard");
  const openTickets = await countOpenSupportTickets(viewer);
  const nav = navFor("MASTER").map((item) => (item.href === "/master/support" ? { ...item, badge: openTickets || undefined } : item));
  return (
    <Shell section="Platform" title="Worqtra" subtitle={ROLE_LABEL.MASTER} userName={viewer.name} nav={nav}>
      {children}
    </Shell>
  );
}
