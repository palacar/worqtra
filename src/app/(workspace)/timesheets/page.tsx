import { accessRole } from "@/lib/guards";
import Link from "next/link";
import { ClockPanel } from "@/components/clock-panel";
import { PageHeader } from "@/components/page-header";
import { RunButton } from "@/components/run-button";
import { StatusBadge } from "@/components/status-badge";
import { addDateKey, formatWeekday, formatWhen, mondayKey, todayKey } from "@/lib/dates";
import { formatHours, hoursBetween, laborCents, money, oneParam } from "@/lib/format";
import { can } from "@/lib/permissions";
import { deleteTimeEntryAction, reviewTimeAction, updateTimeEntryAction } from "@/server/actions";
import { assignableJobs, listTimeEntries, openTimeEntry } from "@/server/time";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Timesheets" };

export default async function TimesheetsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer();
  const params = await searchParams;
  const start = oneParam(params.week) || mondayKey(todayKey());
  const end = addDateKey(start, 6);
  const [entries, open, jobs] = await Promise.all([
    listTimeEntries(viewer, start, end),
    openTimeEntry(viewer),
    assignableJobs(viewer),
  ]);
  const hours = entries.reduce((sum, entry) => sum + (entry.clockOut ? hoursBetween(entry.clockIn, entry.clockOut) : 0), 0);
  return (
    <div>
      <PageHeader
        eyebrow="Time"
        title="Timesheets"
        description={
          viewer.role === "TECHNICIAN"
            ? "Clock in against a job and track your hours."
            : "Clock in against a job. Managers approve submitted time before it hits job cost."
        }
      />
      <div className="mb-4 flex gap-2 text-sm">
        <Link className="rounded-lg border border-line bg-paper px-3 py-2" href={`/timesheets?week=${addDateKey(start, -7)}`}>
          Previous week
        </Link>
        <Link className="rounded-lg border border-line bg-paper px-3 py-2" href="/timesheets">
          This week
        </Link>
        <Link className="rounded-lg border border-line bg-paper px-3 py-2" href={`/timesheets?week=${addDateKey(start, 7)}`}>
          Next week
        </Link>
        <span className="self-center text-stone-500">
          {formatWeekday(start)} – {formatWeekday(end)} · {formatHours(hours)} hrs
        </span>
      </div>
      <div className="mb-6 max-w-md">
        <ClockPanel
          open={open ? { clockIn: open.clockIn.toISOString(), jobTitle: open.job?.title ?? null } : null}
          jobs={jobs.map((job) => ({ id: job.id, label: `${job.number} · ${job.title}` }))}
        />
      </div>
      <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-3">Person</th>
              <th className="px-4 py-3">In</th>
              <th className="px-4 py-3">Hours</th>
              <th className="px-4 py-3">Job</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => {
              const hrs = entry.clockOut ? hoursBetween(entry.clockIn, entry.clockOut) : 0;
              return (
                <tr key={entry.id} className="border-t border-line align-top">
                  <td className="px-4 py-3">{entry.user.name}</td>
                  <td className="px-4 py-3">
                    {formatWhen(entry.clockIn, true)}
                    {entry.notes ? <p className="text-xs text-stone-500">{entry.notes}</p> : null}
                  </td>
                  <td className="px-4 py-3">
                    {entry.clockOut ? formatHours(hrs) : "Open"}
                    {entry.status === "APPROVED" && viewer.role !== "TECHNICIAN" ? (
                      <p className="text-xs text-stone-500">{money(laborCents(hrs, entry.user.hourlyCostCents))}</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">{entry.job ? <Link href={`/jobs/${entry.job.id}`}>{entry.job.number}</Link> : "—"}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={entry.status} />
                    {entry.reviewNote ? <p className="text-xs text-stone-500">{entry.reviewNote}</p> : null}
                  </td>
                  <td className="px-4 py-3">
                    {can(accessRole(viewer), "time.approve") ? (
                      <div className="space-y-2">
                        {entry.status === "SUBMITTED" ? (
                          <div className="flex gap-2">
                            <RunButton label="Approve" run={reviewTimeAction.bind(null, entry.id, "APPROVED", "")} />
                            <RunButton label="Reject" variant="ghost" run={reviewTimeAction.bind(null, entry.id, "REJECTED", "Needs a correction")} />
                          </div>
                        ) : null}
                        <form
                          className="flex flex-wrap gap-1"
                          action={async (formData) => {
                            "use server";
                            await updateTimeEntryAction(entry.id, {
                              clockIn: String(formData.get("clockIn") ?? ""),
                              clockOut: String(formData.get("clockOut") ?? ""),
                              notes: String(formData.get("notes") ?? ""),
                            });
                          }}
                        >
                          <input type="hidden" name="clockIn" value={entry.clockIn.toISOString()} />
                          <input type="hidden" name="clockOut" value={entry.clockOut?.toISOString() ?? ""} />
                          <input name="notes" defaultValue={entry.notes} className="h-8 rounded border border-line px-2 text-xs" aria-label="Timesheet note" />
                          <button className="text-xs text-copper" type="submit">
                            Save
                          </button>
                        </form>
                        <RunButton label="Delete" variant="ghost" confirm="Delete this timesheet entry?" run={deleteTimeEntryAction.bind(null, entry.id)} />
                      </div>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
