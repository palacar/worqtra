import { MemberToggle, TeamForm } from "@/components/editors";
import { PageHeader } from "@/components/page-header";
import { SettingsNav } from "@/components/settings-nav";
import { ROLE_LABEL } from "@/lib/permissions";
import { money } from "@/lib/format";
import { langOf } from "@/lib/i18n";
import { listMembers } from "@/server/team";
import { requireViewer } from "@/server/viewer";

export async function generateMetadata() {
  const viewer = await requireViewer();
  return { title: langOf(viewer) === "es" ? "Equipo" : "Team" };
}

export default async function SettingsTeamPage() {
  const viewer = await requireViewer();
  const members = await listMembers(viewer);
  const spanish = langOf(viewer) === "es";
  return (
    <div className="space-y-4">
      <SettingsNav current="team" showTeam spanish={spanish} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          <PageHeader
            eyebrow={spanish ? "Configuración" : "Settings"}
            title={spanish ? "Equipo" : "Team"}
            description="Admins add managers and technicians. The hourly cost is what job profit uses, not what you bill the client."
          />
          <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
            <table className="w-full min-w-[640px] text-sm">
              <tbody>
                {members.map((member) => (
                  <tr key={member.id} className="border-t border-line">
                    <td className="px-4 py-3">
                      <p className="font-medium">{member.name}</p>
                      <p className="text-xs text-stone-500">{member.email}</p>
                    </td>
                    <td className="px-4 py-3">{ROLE_LABEL[member.role]}</td>
                    <td className="px-4 py-3">{money(member.hourlyCostCents)}/hr</td>
                    <td className="px-4 py-3">{member.active ? "Active" : "Inactive"}</td>
                    <td className="px-4 py-3">
                      {member.role === "MASTER" ? null : (
                        <MemberToggle
                          userId={member.id}
                          active={member.active}
                          role={member.role === "ADMIN" || member.role === "MANAGER" ? member.role : "TECHNICIAN"}
                          canEditTimesheets={member.canEditTimesheets}
                          canDeleteClients={member.canDeleteClients}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <aside className="rounded-2xl border border-line bg-paper p-4">
          <h2 className="mb-3 font-serif text-2xl">Add someone</h2>
          <TeamForm />
        </aside>
      </div>
    </div>
  );
}
