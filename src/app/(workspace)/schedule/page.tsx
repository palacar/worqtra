import { accessRole } from "@/lib/guards";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { VisitForm } from "@/components/editors";
import { ScheduleBoard, type CalendarItem } from "@/components/schedule-board";
import { ScheduleDatePicker } from "@/components/schedule-date-picker";
import { ScheduleMapLoader } from "@/components/schedule-map-loader";
import { listScheduleMap } from "@/server/schedule-map";
import { WorqtraJobBadge } from "@/components/worqtra-job-badge";
import { SendAppointmentButton } from "@/components/send-appointment-button";
import { RescheduleVisitForm } from "@/components/reschedule-visit-form";
import { RunButton } from "@/components/run-button";
import { removeFromCalendarAction, setVisitStatusAction } from "@/server/actions";
import { addDateKey, formatWhen, mondayKey, todayKey, zonedParts } from "@/lib/dates";
import { oneParam } from "@/lib/format";
import { langOf, localeOf, messages } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import { layoutVisits } from "@/lib/pipeline";
import { listCrew, listVisits } from "@/server/schedule";
import { listJobs } from "@/server/jobs";
import { listClients } from "@/server/clients";
import { listRequests } from "@/server/requests";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";

export async function generateMetadata() {
  const viewer = await requireViewer();
  const lang = viewer.role === "TECHNICIAN" ? langOf(viewer) : "en";
  return { title: viewer.role === "TECHNICIAN" ? messages(lang).schedule : "Schedule" };
}

export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer();
  const params = await searchParams;
  const today = todayKey();
  const focus = oneParam(params.date) || today;
  const viewParam = oneParam(params.view);
  const view = viewParam === "day" ? "day" : viewParam === "map" ? "map" : "week";
  const tech = oneParam(params.tech);
  const anchor = view === "week" ? mondayKey(focus) : focus;
  const days = view === "week" ? Array.from({ length: 7 }, (_, index) => addDateKey(anchor, index)) : [focus];
  const canManage = can(accessRole(viewer), "schedule.manage");
  const technician = viewer.role === "TECHNICIAN";
  const lang = technician ? langOf(viewer) : "en";
  const copy = messages(lang);
  const locale = localeOf(lang);
  const [visits, crew, jobs, clients, requests] = await Promise.all([
    listVisits(viewer, days[0], days[days.length - 1], tech),
    listCrew(viewer),
    canManage ? listJobs(viewer) : Promise.resolve([]),
    canManage ? listClients(viewer) : Promise.resolve([]),
    canManage ? listRequests(viewer) : Promise.resolve([]),
  ]);
  const openJobs = jobs.filter((job) => job.status !== "CANCELED" && job.status !== "COMPLETED");
  const mapData = view === "map" ? await listScheduleMap(viewer, focus, technician ? undefined : tech) : null;
  const prev = addDateKey(focus, view === "week" ? -7 : -1);
  const next = addDateKey(focus, view === "week" ? 7 : 1);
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
        const request = visit.request;
        const job = visit.job;
        const item: CalendarItem = {
          id: visit.id,
          kind: request && !job ? "request" : "job",
          title: request && !job ? request.title : (job?.title ?? (technician ? copy.scheduledVisit : "Visit")),
          worqtraJob: Boolean(job?.workOpportunity),
          clientName: request && !job ? request.client.name : (job?.client.name ?? ""),
          href: request && !job ? `/requests/${request.id}` : `/jobs/${visit.jobId}`,
          technicianName: visit.technician?.name ?? (technician ? copy.unassigned : "Unassigned"),
          color: visit.technician?.color ?? (request && !job ? "#1f6b4a" : "#9a3412"),
          startMin: start.minutes,
          endMin: end.minutes,
          col: 0,
          cols: 1,
        };
        return item;
      })
      .filter((visit): visit is CalendarItem => Boolean(visit));
    return { day, items: layoutVisits(items) };
  });

  return (
    <div>
      <PageHeader
        eyebrow={technician ? copy.crew : "Crew"}
        title={technician ? copy.schedule : "Schedule"}
        description={technician ? copy.scheduleSubtitle : "Visits are shown in Central time. Technicians only see their own day."}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link className="rounded-lg border border-line bg-paper px-3 py-2 text-sm" href={query(prev)}>
          {technician ? copy.previous : "Previous"}
        </Link>
        <Link className="rounded-lg border border-line bg-paper px-3 py-2 text-sm" href={query(today)}>
          {technician ? copy.today : "Today"}
        </Link>
        <Link className="rounded-lg border border-line bg-paper px-3 py-2 text-sm" href={query(next)}>
          {technician ? copy.next : "Next"}
        </Link>
        <Link className={`rounded-lg px-3 py-2 text-sm ${view === "day" ? "bg-ink text-white" : "border border-line bg-paper"}`} href={query(focus, "day")}>
          {technician ? copy.day : "Day"}
        </Link>
        <Link className={`rounded-lg px-3 py-2 text-sm ${view === "week" ? "bg-ink text-white" : "border border-line bg-paper"}`} href={query(focus, "week")}>
          {technician ? copy.week : "Week"}
        </Link>
        <Link className={`rounded-lg px-3 py-2 text-sm ${view === "map" ? "bg-ink text-white" : "border border-line bg-paper"}`} href={query(focus, "map")}>
          {technician ? copy.mapView : "Map view"}
        </Link>
        {view === "map" ? <ScheduleDatePicker date={focus} view="map" tech={technician ? undefined : tech} /> : null}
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

      {mapData ? (
        <ScheduleMapLoader
          stops={mapData.mapped}
          unmapped={mapData.unmapped}
          labels={{
            directions: technician ? copy.directions : "Directions",
            openJob: technician ? copy.openJob : "Open job",
            couldntMap: technician ? copy.couldntMap : "Couldn't map",
            empty: technician ? copy.noMapVisits : "No visits on this day.",
            unassigned: technician ? copy.unassigned : "Unassigned",
            time: technician ? copy.mapTime : "Time",
            address: technician ? copy.mapAddress : "Address",
            assigned: technician ? copy.mapAssigned : "Assigned",
            status: technician ? copy.mapStatus : "Status",
            completed: technician ? copy.mapCompleted : "Completed",
            scheduled: technician ? copy.mapScheduled : "Scheduled",
          }}
        />
      ) : null}

      {canManage && view !== "map" ? (
        <div className="mb-4 rounded-2xl border border-line bg-paper p-4">
          <h2 className="mb-3 font-serif text-xl">Assign a visit</h2>
          <VisitForm
            date={focus}
            jobs={openJobs.map((job) => ({ id: job.id, label: `${job.number} · ${job.title}` }))}
            people={crew.map((person) => ({ id: person.id, name: person.name }))}
          />
        </div>
      ) : null}

      {view !== "map" ? <ScheduleBoard
        days={days}
        today={today}
        columns={byDay}
        canManage={canManage}
        createsBlocked={await createsBlocked(viewer)}
        clients={clients.map((client) => ({
          id: client.id,
          name: client.name,
          companyName: client.companyName,
          email: client.email,
          phone: client.phone,
          properties: client.properties.map((property) => ({
            id: property.id,
            label: property.label,
            line1: property.line1,
            city: property.city,
            state: property.state,
            postalCode: property.postalCode,
          })),
        }))}
        jobs={openJobs.map((job) => ({ id: job.id, label: `${job.number} · ${job.title} · ${job.client.name}` }))}
        requests={requests
          .filter((request) => request.status !== "LOST" && request.status !== "CLOSED")
          .map((request) => ({ id: request.id, label: `${request.title} · ${request.client.name}` }))}
        people={crew.map((person) => ({ id: person.id, name: person.name }))}
        locale={locale}
        labels={technician ? { openDay: copy.openDay, request: copy.request, job: copy.job } : undefined}
      /> : null}

      {canManage && view !== "map" ? (
        <ul className="mt-6 space-y-2">
          {visits.map((visit) => {
            const title = visit.request && !visit.job ? visit.request.title : (visit.job?.title ?? "Visit");
            return (
              <li key={visit.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper px-3 py-2 text-sm">
                <span>
                  {formatWhen(visit.startsAt, true)} · {visit.request && !visit.job ? "Request" : "Job"} · {title} · {visit.technician?.name ?? "Unassigned"}
                  {visit.job?.workOpportunity ? <WorqtraJobBadge className="ml-2" /> : null}
                </span>
                <span className="flex flex-wrap gap-2">
                  <RescheduleVisitForm
                    visitId={visit.id}
                    date={zonedParts(visit.startsAt).dateKey}
                    start={`${String(Math.floor(zonedParts(visit.startsAt).minutes / 60)).padStart(2, "0")}:${String(zonedParts(visit.startsAt).minutes % 60).padStart(2, "0")}`}
                    end={`${String(Math.floor(zonedParts(visit.endsAt).minutes / 60)).padStart(2, "0")}:${String(zonedParts(visit.endsAt).minutes % 60).padStart(2, "0")}`}
                    technicianId={visit.technicianId}
                  />
                  <SendAppointmentButton visitId={visit.id} />
                  <RunButton label="Done" run={setVisitStatusAction.bind(null, visit.id, "COMPLETED", visit.jobId ?? "")} />
                  <RunButton label="Remove from calendar" variant="ghost" run={removeFromCalendarAction.bind(null, visit.id)} />
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
