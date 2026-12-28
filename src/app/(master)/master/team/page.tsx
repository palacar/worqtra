import { MasterTeamActions, MasterTeamForm } from "@/components/master-team-admin";
import { PageHeader } from "@/components/page-header";
import { formatWhen } from "@/lib/dates";
import { listMasterUsers } from "@/server/master-team";
import { requireMasterViewer } from "@/server/viewer";

export const metadata = { title: "Master Team" };

export default async function MasterTeamPage() {
  const viewer = await requireMasterViewer("manageTeam");
  const users = await listMasterUsers(viewer);
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div>
        <PageHeader
          eyebrow="Worqtra platform"
          title="Master Team"
          description="Add Master Admins, set page permissions, resend password setup links, and deactivate or remove access. The Owner Master Admin cannot be deactivated, deleted, or have permissions removed."
        />
        <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-t border-line align-top">
                  <td className="px-4 py-3 font-medium">
                    {user.name}
                    {user.isMasterOwner ? <span className="ml-2 rounded-full bg-copper-soft px-2 py-0.5 text-xs text-copper">Owner</span> : null}
                  </td>
                  <td className="px-4 py-3">{user.email}</td>
                  <td className="px-4 py-3">{user.active ? "Active" : "Inactive"}</td>
                  <td className="px-4 py-3">{formatWhen(user.createdAt)}</td>
                  <td className="px-4 py-3">
                    <MasterTeamActions
                      userId={user.id}
                      active={user.active}
                      self={user.id === viewer.userId}
                      owner={user.isMasterOwner}
                      permissions={user.masterPermissions}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <aside className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="mb-3 font-serif text-2xl">Add Master Admin</h2>
        <MasterTeamForm />
      </aside>
    </div>
  );
}
