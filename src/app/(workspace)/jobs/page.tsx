import Link from "next/link";
import { ClickableRow } from "@/components/clickable-row";
import { ListPager } from "@/components/list-pager";
import { ListToolbar } from "@/components/list-toolbar";
import { PageHeader } from "@/components/page-header";
import { SortHeader } from "@/components/sort-header";
import { StatusBadge } from "@/components/status-badge";
import { WorqtraJobBadge } from "@/components/worqtra-job-badge";
import { SuspendedCreateNotice } from "@/components/suspended-create-notice";
import { formatWhen } from "@/lib/dates";
import { langOf, localeOf, messages } from "@/lib/i18n";
import { OFFICE_LIST_LABELS, TECH_LIST_LABELS } from "@/lib/list-labels";
import { parseListQuery } from "@/lib/list-query";
import { can } from "@/lib/permissions";
import { accessRole } from "@/lib/guards";
import { listJobsPage } from "@/server/list-pages";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";

export async function generateMetadata() {
  const viewer = await requireViewer();
  const lang = viewer.role === "TECHNICIAN" ? langOf(viewer) : "en";
  return { title: viewer.role === "TECHNICIAN" ? messages(lang).myJobs : "Jobs" };
}

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer();
  const query = parseListQuery(await searchParams, { sort: "date", dir: "desc" });
  const { total, rows } = await listJobsPage(viewer, query);
  const technician = viewer.role === "TECHNICIAN";
  const lang = technician ? langOf(viewer) : "en";
  const copy = messages(lang);
  const locale = localeOf(lang);
  const spanish = technician && lang === "es";
  const labels = spanish ? TECH_LIST_LABELS : OFFICE_LIST_LABELS;
  const canCreate = can(accessRole(viewer), "jobs.write");
  const blocked = canCreate ? await createsBlocked(viewer) : false;
  const statusOptions = [
    { value: "ALL", label: labels.all },
    { value: "UNSCHEDULED", label: spanish ? "Sin programar" : "Unscheduled" },
    { value: "SCHEDULED", label: spanish ? "Programado" : "Scheduled" },
    { value: "LATE", label: spanish ? "Atrasado" : "Late" },
    { value: "IN_PROGRESS", label: spanish ? "En progreso" : "In progress" },
    { value: "COMPLETED", label: spanish ? "Completado" : "Completed" },
    { value: "CANCELED", label: spanish ? "Cancelado" : "Canceled" },
  ];
  return (
    <div>
      <PageHeader
        eyebrow={technician ? copy.work : "Work"}
        title={technician ? `${copy.myJobs} (${total})` : `All jobs (${total} ${total === 1 ? "result" : "results"})`}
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
      <ListToolbar
        path="/jobs"
        query={query}
        statusOptions={statusOptions}
        searchPlaceholder={technician ? copy.searchJobs : "Search jobs..."}
        labels={labels}
      />
      <div className="hidden overflow-x-auto rounded-2xl border border-line bg-paper md:block">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-[#f8fafc] text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-3"><SortHeader path="/jobs" query={query} column="number" label={technician ? copy.jobCol : "Job"} /></th>
              <th className="px-4 py-3"><SortHeader path="/jobs" query={query} column="client" label={technician ? copy.clientCol : "Client"} /></th>
              <th className="px-4 py-3"><SortHeader path="/jobs" query={query} column="title" label={spanish ? "Título" : "Title"} /></th>
              <th className="px-4 py-3"><SortHeader path="/jobs" query={query} column="status" label={technician ? copy.statusCol : "Status"} /></th>
              <th className="px-4 py-3">{technician ? copy.assignedCol : "Assigned"}</th>
              <th className="px-4 py-3"><SortHeader path="/jobs" query={query} column="date" label={spanish ? "Creado" : "Created"} defaultDir="desc" /></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((job) => (
              <ClickableRow key={job.id} href={`/jobs/${job.id}`}>
                <td className="px-4 py-3 font-medium text-copper">{job.number}</td>
                <td className="px-4 py-3 font-semibold">{job.client.name}</td>
                <td className="px-4 py-3">
                  <span className="flex flex-wrap items-center gap-2">
                    {job.title}
                    {job.workOpportunity ? <WorqtraJobBadge /> : null}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    <StatusBadge status={job.late ? "LATE" : job.status} lang={lang} />
                    {job.lastFieldOutcome ? <StatusBadge status={job.lastFieldOutcome} lang={lang} /> : null}
                  </div>
                </td>
                <td className="px-4 py-3">{job.assignedTechnician?.name ?? "—"}</td>
                <td className="px-4 py-3">{formatWhen(job.createdAt, false, locale)}</td>
              </ClickableRow>
            ))}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-stone-500">{technician ? copy.noJobs : "No jobs match these filters."}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <ul className="space-y-3 md:hidden">
        {rows.map((job) => (
          <li key={job.id}>
            <Link href={`/jobs/${job.id}`} className="block rounded-2xl border border-line bg-paper p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold">{job.client.name}</p>
                <StatusBadge status={job.late ? "LATE" : job.status} lang={lang} />
              </div>
              <p className="mt-1 text-sm">{job.number} · {job.title}</p>
              <p className="mt-1 text-sm text-stone-500">{job.assignedTechnician?.name ?? "—"}</p>
              <p className="mt-2 text-xs text-stone-500">{formatWhen(job.createdAt, false, locale)}</p>
            </Link>
          </li>
        ))}
      </ul>
      <ListPager path="/jobs" query={query} total={total} label={labels.next === "Siguiente" ? "Página" : "Page"} />
    </div>
  );
}
