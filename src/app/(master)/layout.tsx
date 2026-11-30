import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { navFor } from "@/lib/nav";
import { ROLE_LABEL } from "@/lib/permissions";
import { requireViewer } from "@/server/viewer";

export default async function MasterLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  if (viewer.role !== "MASTER") redirect("/dashboard");
  return (
    <Shell section="Platform" title="Fieldline" subtitle={ROLE_LABEL.MASTER} userName={viewer.name} nav={navFor("MASTER")}>
      {children}
    </Shell>
  );
}
