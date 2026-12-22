import Link from "next/link";
import { ListSearch } from "@/components/list-search";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { formatWhen } from "@/lib/dates";
import { formatAddress } from "@/lib/format";
import { moneySearchText } from "@/lib/search-match";
import { listJobs } from "@/server/jobs";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Jobs" };

export default async function JobsPage() {
  const viewer = await requireViewer();
  const jobs = await listJobs(viewer);
  return (
    <div>
      <PageHeader
        eyebrow="Work"
        title={viewer.role === "TECHNICIAN" ? "My jobs" : "Jobs"}
        description={viewer.role === "TECHNICIAN" ? "Jobs assigned to you." : "Jobs come from approved estimates. Technicians only see work assigned to them."}
      />
      <ListSearch
        targetId="jobs-list"
        placeholder={viewer.role === "TECHNICIAN" ? "Search assigned jobs..." : "Search number, title, client, address, or amount"}
      />
      <div id="jobs-list" className="overflow-x-auto rounded-2xl border border-line bg-paper">
        <table className="w-full min-w-[680px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-3">Job</th>
              <th className="px-4 py-3">Client</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Assigned</th>
              <th className="px-4 py-3">Next visit</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => {
              const next = job.visits.find((visit) => visit.startsAt >= new Date() && visit.status === "SCHEDULED") ?? job.visits[0];
              const amount = viewer.role === "TECHNICIAN" ? null : (job.estimate?.totalCents ?? job.invoices[0]?.totalCents ?? null);
              return (
                <tr
                  key={job.id}
                  className="border-t border-line"
                  data-search={`${job.number} ${job.title} ${job.client.name} ${job.property ? formatAddress(job.property) : ""} ${amount != null ? moneySearchText(amount) : ""}`}
                  data-amount={amount ?? ""}
                >
                  <td className="px-4 py-3">
                    <Link className="font-medium text-copper" href={`/jobs/${job.id}`}>
                      {job.number}
                    </Link>
                    <p>{job.title}</p>
                  </td>
                  <td className="px-4 py-3">{job.client.name}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={job.status} />
                  </td>
                  <td className="px-4 py-3">{job.assignedTechnician?.name ?? "—"}</td>
                  <td className="px-4 py-3">{next ? formatWhen(next.startsAt, true) : "—"}</td>
                </tr>
              );
            })}
            {jobs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-stone-500">
                  No jobs yet.
                </td>
              </tr>
            ) : (
              <tr data-search-empty hidden>
                <td colSpan={5} className="px-4 py-8 text-center text-stone-500">
                  No matches
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
