import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { VisitForm } from "@/components/editors";
import { RunButton } from "@/components/run-button";
import { setVisitStatusAction } from "@/server/actions";
import { addDateKey, formatTimeFromMinutes, formatWeekday, formatWhen, mondayKey, todayKey, zonedParts } from "@/lib/dates";
import { oneParam } from "@/lib/format";
import { can } from "@/lib/permissions";
import { layoutVisits } from "@/lib/pipeline";
import { listCrew, listVisits } from "@/server/schedule";
import { listJobs } from "@/server/jobs";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Schedule" };

const START = 7 * 60;
const END = 18 * 60;

export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer();
  const params = await searchParams;
  const today = todayKey();
  const focus = oneParam(params.date) || today;
  const view = oneParam(params.view) === "day" ? "day" : "week";
  const tech = oneParam(params.tech);
  const anchor = view === "day" ? focus : mondayKey(focus);
  const days = view === "day" ? [focus] : Array.from({ length: 7 }, (_, index) => addDateKey(anchor, index));
  const [visits, crew, jobs] = await Promise.all([
    listVisits(viewer, days[0], days[days.length - 1], tech),
    listCrew(viewer),
    can(viewer.role, "schedule.manage") ? listJobs(viewer) : Promise.resolve([]),
  ]);
  const openJobs = jobs.filter((job) => job.status !== "CANCELED" && job.status !== "COMPLETED");
  const prev = addDateKey(focus, view === "day" ? -1 : -7);
  const next = addDateKey(focus, view === "day" ? 1 : 7);
  const query = (date: string, nextView = view) => {
    const search = new URLSearchParams({ view: nextView, date });
    if (tech) search.set("tech", tech);
    return `/schedule?${search.toString()}`;
  };

  const byDay = days.map((day) => {
    const items = visits
      .map((visit) => {
        const start = zonedParts(visit.startsAt);
        const end = zonedParts(visit.endsAt);
        if (start.dateKey !== day) return null;
        return { ...visit, startMin: start.minutes, endMin: end.minutes };
      })
      .filter((visit): visit is NonNullable<typeof visit> => Boolean(visit));
    return { day, items: layoutVisits(items) };
  });

  return (
    <div>
      <PageHeader eyebrow="Crew" title="Schedule" description="Visits are shown in Central time. Technicians only see their own day." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link className="rounded-lg border border-line bg-paper px-3 py-2 text-sm" href={query(prev)}>
          Previous
        </Link>
        <Link className="rounded-lg border border-line bg-paper px-3 py-2 text-sm" href={query(today)}>
          Today
        </Link>
        <Link className="rounded-lg border border-line bg-paper px-3 py-2 text-sm" href={query(next)}>
          Next
        </Link>
        <Link className={`rounded-lg px-3 py-2 text-sm ${view === "day" ? "bg-ink text-white" : "border border-line bg-paper"}`} href={query(focus, "day")}>
          Day
        </Link>
        <Link className={`rounded-lg px-3 py-2 text-sm ${view === "week" ? "bg-ink text-white" : "border border-line bg-paper"}`} href={query(focus, "week")}>
          Week
        </Link>
        {viewer.role !== "TECHNICIAN"
          ? crew.map((person) => (
              <Link
                key={person.id}
                href={`/schedule?view=${view}&date=${focus}&tech=${person.id}`}
                className="rounded-full border border-line bg-paper px-3 py-1 text-xs"
                style={{ borderColor: person.color }}
              >
                {person.name}
              </Link>
            ))
          : null}
        {tech ? (
          <Link className="text-sm text-copper" href={query(focus)}>
            All crew
          </Link>
        ) : null}
      </div>

      {can(viewer.role, "schedule.manage") ? (
        <div className="mb-4 rounded-2xl border border-line bg-paper p-4">
          <h2 className="mb-3 font-serif text-xl">Assign a visit</h2>
          <VisitForm
            date={focus}
            jobs={openJobs.map((job) => ({ id: job.id, label: `${job.number} · ${job.title}` }))}
            people={crew.map((person) => ({ id: person.id, name: person.name }))}
          />
        </div>
      ) : null}

      <div className="hidden lg:block">
        <div className="grid gap-2" style={{ gridTemplateColumns: `64px repeat(${days.length}, minmax(0, 1fr))` }}>
          <div />
          {days.map((day) => (
            <div key={day} className={`rounded-t-lg px-2 py-2 text-sm ${day === today ? "bg-copper text-white" : "bg-paper"}`}>
              {formatWeekday(day)}
            </div>
          ))}
          <div className="relative h-[640px]">
            {Array.from({ length: 11 }, (_, index) => (
              <div key={index} className="absolute left-0 right-0 text-[11px] text-stone-400" style={{ top: `${(index / 11) * 100}%` }}>
                {formatTimeFromMinutes(START + index * 60)}
              </div>
            ))}
          </div>
          {byDay.map((column) => (
            <div key={column.day} className="relative h-[640px] rounded-b-xl border border-line bg-paper">
              {column.items
                .filter((visit) => visit.endMin > START && visit.startMin < END)
                .map((visit) => {
                  const top = Math.max(0, visit.startMin - START);
                  const bottom = Math.min(END, visit.endMin) - START;
                  const span = END - START;
                  return (
                    <Link
                      key={visit.id}
                      href={`/jobs/${visit.jobId}`}
                      className="absolute overflow-hidden rounded-md px-2 py-1 text-xs text-white"
                      style={{
                        top: `${(top / span) * 100}%`,
                        height: `${Math.max(8, ((bottom - top) / span) * 100)}%`,
                        left: `${(visit.col / visit.cols) * 100}%`,
                        width: `${100 / visit.cols}%`,
                        background: visit.technician.color,
                      }}
                    >
                      <span className="block font-medium">{visit.job.title}</span>
                      <span className="block opacity-90">{visit.technician.name.split(" ")[0]}</span>
                    </Link>
                  );
                })}
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-4 lg:hidden">
        {byDay.map((column) => (
          <section key={column.day} className="rounded-2xl border border-line bg-paper p-4">
            <h2 className="font-serif text-xl">{formatWeekday(column.day)}</h2>
            {column.items.length === 0 ? <p className="mt-2 text-sm text-stone-500">Open day.</p> : null}
            <ul className="mt-2 space-y-2">
              {column.items.map((visit) => (
                <li key={visit.id} className="rounded-xl border border-line p-3 text-sm">
                  <Link href={`/jobs/${visit.jobId}`} className="font-medium">
                    {visit.job.title}
                  </Link>
                  <p className="text-stone-600">
                    {formatTimeFromMinutes(visit.startMin)} – {formatTimeFromMinutes(visit.endMin)} · {visit.technician.name}
                  </p>
                  <p className="text-stone-500">{visit.job.client.name}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {can(viewer.role, "schedule.manage") ? (
        <ul className="mt-6 space-y-2">
          {visits.map((visit) => (
            <li key={visit.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper px-3 py-2 text-sm">
              <span>
                {formatWhen(visit.startsAt, true)} · {visit.job.title} · {visit.technician.name}
              </span>
              <span className="flex gap-2">
                <RunButton label="Done" run={setVisitStatusAction.bind(null, visit.id, "COMPLETED", visit.jobId)} />
                <RunButton label="Cancel" variant="ghost" run={setVisitStatusAction.bind(null, visit.id, "CANCELED", visit.jobId)} />
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
