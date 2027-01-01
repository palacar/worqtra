import Link from "next/link";
import { ListSearch } from "@/components/list-search";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { WorqtraJobBadge } from "@/components/worqtra-job-badge";
import { formatWhen } from "@/lib/dates";
import { formatAddress } from "@/lib/format";
import { langOf, localeOf, messages } from "@/lib/i18n";
import { moneySearchText } from "@/lib/search-match";
import { listJobs } from "@/server/jobs";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";
import { SuspendedCreateNotice } from "@/components/suspended-create-notice";
import { can } from "@/lib/permissions";
import { accessRole } from "@/lib/guards";

export async function generateMetadata() {
  const viewer = await requireViewer();
  const lang = viewer.role === "TECHNICIAN" ? langOf(viewer) : "en";
  return { title: viewer.role === "TECHNICIAN" ? messages(lang).myJobs : "Jobs" };
}

export default async function JobsPage() {
  const viewer = await requireViewer();
  const jobs = await listJobs(viewer);
  const technician = viewer.role === "TECHNICIAN";
  const lang = technician ? langOf(viewer) : "en";
  const copy = messages(lang);
  const locale = localeOf(lang);
  const canCreate = can(accessRole(viewer), "jobs.write");
  const blocked = canCreate ? await createsBlocked(viewer) : false;
  return (
    <div>
      <PageHeader
        eyebrow={technician ? copy.work : "Work"}
        title={technician ? copy.myJobs : "Jobs"}
        description={technician ? copy.jobsSubtitle : "Create a job from scratch, or convert an approved quote. Technicians only see work assigned to them."}
        action={canCreate && !blocked ? { href: "/jobs/new", label: "New job" } : undefined}
      />
      {blocked ? <div className="mb-4"><SuspendedCreateNotice /></div> : null}
      {technician ? (
        <p className="mb-4">
          <Link className="text-sm text-copper" href="/schedule?view=map">
            {copy.mapView}
          </Link>
        </p>
      ) : null}
      <ListSearch
        targetId="jobs-list"
        placeholder={technician ? copy.searchJobs : "Search number, title, client, address, or amount"}
      />
      <div id="jobs-list" className="overflow-x-auto rounded-2xl border border-line bg-paper">
        <table className="w-full min-w-[680px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-3">{technician ? copy.jobCol : "Job"}</th>
              <th className="px-4 py-3">{technician ? copy.clientCol : "Client"}</th>
              <th className="px-4 py-3">{technician ? copy.statusCol : "Status"}</th>
              <th className="px-4 py-3">{technician ? copy.assignedCol : "Assigned"}</th>
              <th className="px-4 py-3">{technician ? copy.nextVisit : "Next visit"}</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => {
              const next = job.visits.find((visit) => visit.startsAt >= new Date() && visit.status === "SCHEDULED") ?? job.visits[0];
              const amount = technician ? null : (job.estimate?.totalCents ?? job.invoices[0]?.totalCents ?? null);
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
                    <p className="flex flex-wrap items-center gap-2">
                      <span>{job.title}</span>
                      {job.workOpportunity ? <WorqtraJobBadge /> : null}
                    </p>
                  </td>
                  <td className="px-4 py-3">{job.client.name}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      <StatusBadge status={job.status} lang={lang} />
                      {job.lastFieldOutcome ? <StatusBadge status={job.lastFieldOutcome} lang={lang} /> : null}
                    </div>
                  </td>
                  <td className="px-4 py-3">{job.assignedTechnician?.name ?? "—"}</td>
                  <td className="px-4 py-3">{next ? formatWhen(next.startsAt, true, locale) : "—"}</td>
                </tr>
              );
            })}
            {jobs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-stone-500">
                  {technician ? copy.noJobs : "No jobs yet."}
                </td>
              </tr>
            ) : (
              <tr data-search-empty hidden>
                <td colSpan={5} className="px-4 py-8 text-center text-stone-500">
                  {technician ? copy.noMatches : "No matches"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
