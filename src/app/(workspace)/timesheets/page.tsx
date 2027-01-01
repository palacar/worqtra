import { accessRole, canEditTimesheets } from "@/lib/guards";
import Link from "next/link";
import { ClockPanel } from "@/components/clock-panel";
import { PageHeader } from "@/components/page-header";
import { RunButton } from "@/components/run-button";
import { StatusBadge } from "@/components/status-badge";
import { mapsUrl, milesBetween } from "@/lib/clock-location";
import { addDateKey, formatWhen, sunSatRange, todayKeyIn } from "@/lib/dates";
import { dailySubtotals, summarizePeople } from "@/lib/timesheet-hours";
import { TimesheetFilters } from "@/components/timesheet-filters";
import { formatHours, hoursBetween, laborCents, money, oneParam } from "@/lib/format";
import { langOf, localeOf, messages } from "@/lib/i18n";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { deleteTimeEntryAction, reviewTimeAction, updateTimeEntryAction } from "@/server/actions";
import { geocodeAddress } from "@/server/geocode";
import { listTimeEntries, openTimeEntry } from "@/server/time";
import { listJobTime } from "@/server/job-time";
import { summarizeJobTime } from "@/lib/job-time";
import { fieldOutcomeLabel } from "@/lib/field-outcomes";
import { requireViewer } from "@/server/viewer";

export async function generateMetadata() {
  const viewer = await requireViewer();
  const lang = viewer.role === "TECHNICIAN" ? langOf(viewer) : "en";
  return { title: viewer.role === "TECHNICIAN" ? messages(lang).myHours : "Timesheets" };
}

function addressOf(property: { line1: string; city: string; state: string; postalCode: string } | null | undefined) {
  if (!property) return "";
  return `${property.line1}, ${property.city}, ${property.state} ${property.postalCode}`;
}

export default async function TimesheetsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await requireViewer();
  const params = await searchParams;
  const technician = viewer.role === "TECHNICIAN";
  const company = viewer.companyId
    ? await prisma.company.findUnique({ where: { id: viewer.companyId }, select: { requireClockLocation: true, timezone: true } })
    : null;
  const timeZone = company?.timezone || "America/Chicago";
  const today = todayKeyIn(timeZone);
  const thisWeek = sunSatRange(today);
  const lastWeek = sunSatRange(addDateKey(thisWeek.from, -1));
  const preset = (oneParam(params.preset) as "last-week" | "this-week" | "custom") || (technician ? "custom" : "last-week");
  const start = technician
    ? oneParam(params.from) || thisWeek.from
    : preset === "this-week"
      ? thisWeek.from
      : preset === "custom"
        ? oneParam(params.from) || lastWeek.from
        : lastWeek.from;
  const end = technician
    ? oneParam(params.to) || thisWeek.to
    : preset === "this-week"
      ? thisWeek.to
      : preset === "custom"
        ? oneParam(params.to) || lastWeek.to
        : lastWeek.to;
  const personId = technician ? viewer.userId : oneParam(params.person) || "all";
  const lang = technician ? langOf(viewer) : "en";
  const copy = messages(lang);
  const locale = localeOf(lang);
  const canEdit = canEditTimesheets(viewer);
  const showLocation = technician || canEdit || accessRole(viewer) === "ADMIN" || accessRole(viewer) === "MANAGER";
  const people = technician
    ? []
    : await prisma.user.findMany({
        where: { companyId: viewer.companyId ?? "", active: true, role: { in: ["ADMIN", "MANAGER", "TECHNICIAN"] } },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      });
  const [entries, weekEntries, open, jobTimeRows] = await Promise.all([
    listTimeEntries(viewer, start, end, personId === "all" ? undefined : personId),
    technician ? listTimeEntries(viewer, thisWeek.from, thisWeek.to) : Promise.resolve([]),
    openTimeEntry(viewer),
    technician ? Promise.resolve([]) : listJobTime(viewer, start, end, personId === "all" ? undefined : personId),
  ]);
  const jobTime = summarizeJobTime(jobTimeRows);
  const hours = entries.reduce((sum, entry) => sum + (entry.clockOut ? hoursBetween(entry.clockIn, entry.clockOut) : 0), 0);
  const weekHours = weekEntries.reduce((sum, entry) => sum + (entry.clockOut ? hoursBetween(entry.clockIn, entry.clockOut) : 0), 0);
  const located = await Promise.all(
    entries.map(async (entry) => {
      const address = entry.job ? addressOf(entry.job.property) : "";
      const point = showLocation && address ? await geocodeAddress(address) : null;
      const inDistance =
        point && entry.clockInLat != null && entry.clockInLng != null
          ? milesBetween({ lat: entry.clockInLat, lng: entry.clockInLng }, point)
          : null;
      const outDistance =
        point && entry.clockOutLat != null && entry.clockOutLng != null
          ? milesBetween({ lat: entry.clockOutLat, lng: entry.clockOutLng }, point)
          : null;
      return { entry, inDistance, outDistance };
    }),
  );
  return (
    <div>
      <PageHeader
        eyebrow={technician ? copy.time : "Time"}
        title={technician ? copy.myHours : "Timesheets"}
        description={
          technician
            ? copy.myHoursSubtitle
            : "Clock in to General shift. Job time is tracked separately from check-in to check-out."
        }
      />
      {technician ? (
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-line bg-paper p-4">
            <p className="text-xs uppercase tracking-wide text-stone-500">{copy.weekTotal}</p>
            <p className="font-serif text-3xl">{formatHours(weekHours)} {copy.hrs}</p>
          </div>
          <div className="rounded-2xl border border-line bg-paper p-4">
            <p className="text-xs uppercase tracking-wide text-stone-500">{copy.rangeTotal}</p>
            <p className="font-serif text-3xl">{formatHours(hours)} {copy.hrs}</p>
          </div>
        </div>
      ) : null}
      {technician ? (
        <form className="mb-4 flex flex-wrap items-end gap-2 text-sm" action="/timesheets">
          <label className="grid gap-1">
            {copy.fromDate}
            <input type="date" name="from" defaultValue={start} className="h-10 rounded-lg border border-line px-3" />
          </label>
          <label className="grid gap-1">
            {copy.toDate}
            <input type="date" name="to" defaultValue={end} className="h-10 rounded-lg border border-line px-3" />
          </label>
          <button className="h-10 rounded-lg border border-line bg-paper px-3">{copy.applyRange}</button>
        </form>
      ) : (
        <>
          <TimesheetFilters
            people={people}
            personId={personId}
            preset={preset === "custom" || preset === "this-week" ? preset : "last-week"}
            from={start}
            to={end}
            lastWeek={lastWeek}
            thisWeek={thisWeek}
          />
          <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
            <p className="font-medium">{formatHours(hours)} hrs in this range</p>
            <a className="rounded-lg border border-line bg-paper px-3 py-2" href={`/api/time/export?from=${start}&to=${end}&person=${personId}`}>
              Export CSV
            </a>
          </div>
          {personId === "all" ? (
            <ul className="mb-4 space-y-2">
              {summarizePeople(
                entries.map((entry) => ({ userId: entry.userId, userName: entry.user.name, clockIn: entry.clockIn, clockOut: entry.clockOut })),
                timeZone,
              ).map((person) => (
                <li key={person.userId}>
                  <a
                    className="block rounded-2xl border border-line bg-paper p-4"
                    href={`/timesheets?preset=${preset}&from=${start}&to=${end}&person=${person.userId}`}
                  >
                    <p className="font-medium">{person.name}</p>
                    <p className="text-sm text-stone-600">
                      {formatHours(person.hours)} hrs · Regular {formatHours(person.regular)} · Overtime {formatHours(person.overtime)}
                    </p>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="mb-4 space-y-1 text-sm text-stone-600">
              {dailySubtotals(
                entries.map((entry) => ({ userId: entry.userId, userName: entry.user.name, clockIn: entry.clockIn, clockOut: entry.clockOut })),
                timeZone,
              ).map((day) => (
                <li key={day.date}>
                  {day.date}: {formatHours(day.hours)} hrs
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <div className="mb-6 max-w-md">
        <ClockPanel
          open={open ? { clockIn: open.clockIn.toISOString(), jobTitle: open.job?.title ?? null } : null}
          copy={technician ? copy : undefined}
          requireLocation={company?.requireClockLocation !== false}
        />
      </div>
      {!technician ? (
        <section className="mb-6 rounded-2xl border border-line bg-paper p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-2xl">Job time</h2>
            <a className="rounded-lg border border-line bg-white px-3 py-2 text-sm" href={`/api/time/job-export?from=${start}&to=${end}&person=${personId}`}>
              Export job time CSV
            </a>
          </div>
          <p className="mb-3 text-sm text-stone-600">{formatHours(jobTime.total)} hrs from check-in to check-out in this range</p>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="text-sm font-medium">Totals per job</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {jobTime.jobs.map((job) => (
                  <li key={job.key}>
                    {job.label}: {formatHours(job.hours)} hrs
                  </li>
                ))}
                {jobTime.jobs.length === 0 ? <li className="text-stone-500">No job check-ins in this range.</li> : null}
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-medium">Totals per person</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {jobTime.people.map((person) => (
                  <li key={person.userId}>
                    {person.name}: {formatHours(person.hours)} hrs
                  </li>
                ))}
                {jobTime.people.length === 0 ? <li className="text-stone-500">No job time in this range.</li> : null}
              </ul>
            </div>
          </div>
          <ul className="mt-4 space-y-2 text-sm">
            {jobTimeRows.map((row) => (
              <li key={`${row.userId}-${row.checkInAt.toISOString()}`} className="rounded-xl border border-line p-3">
                <p className="font-medium">{row.userName}</p>
                <p className="text-stone-600">{row.jobLabel}</p>
                <p className="text-stone-600">
                  In: {formatWhen(row.checkInAt, true, locale)} · Out: {row.checkOutAt ? formatWhen(row.checkOutAt, true, locale) : "Open"}
                </p>
                <p className="text-stone-600">
                  {row.checkOutAt ? `${formatHours(hoursBetween(row.checkInAt, row.checkOutAt))} hrs` : "Open"}
                  {row.outcome ? ` · ${fieldOutcomeLabel(row.outcome)}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <ul className={`space-y-3 ${!technician && personId === "all" ? "hidden" : ""}`}>
        {located.map(({ entry, inDistance, outDistance }) => {
          const hrs = entry.clockOut ? hoursBetween(entry.clockIn, entry.clockOut) : 0;
          return (
            <li key={entry.id} className="rounded-2xl border border-line bg-paper p-4 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{entry.user.name}</p>
                  <p className="text-stone-600">
                    {technician ? copy.in : "In"}: {formatWhen(entry.clockIn, true, locale)}
                  </p>
                  <p className="text-stone-600">
                    {technician ? copy.out : "Out"}: {entry.clockOut ? formatWhen(entry.clockOut, true, locale) : technician ? copy.open : "Open"}
                  </p>
                  <p className="text-stone-600">
                    {technician ? copy.duration : "Duration"}: {entry.clockOut ? `${formatHours(hrs)} ${technician ? copy.hrs : "hrs"}` : technician ? copy.open : "Open"}
                  </p>
                  {entry.job ? <Link href={`/jobs/${entry.job.id}`}>{entry.job.number} · {entry.job.title}</Link> : <p>{technician ? copy.noJob : "General shift"}</p>}
                  {entry.notes ? <p className="text-xs text-stone-500">{entry.notes}</p> : null}
                </div>
                <StatusBadge status={entry.status} lang={lang} />
              </div>
              {entry.status === "APPROVED" && viewer.role !== "TECHNICIAN" ? (
                <p className="mt-1 text-xs text-stone-500">{money(laborCents(hrs, entry.user.hourlyCostCents))}</p>
              ) : null}
              {showLocation || technician ? (
                <div className="mt-2 space-y-1 text-xs text-stone-600">
                  <LocationLine
                    label={technician ? copy.in : "In"}
                    lat={entry.clockInLat}
                    lng={entry.clockInLng}
                    accuracy={entry.clockInAccuracy}
                    unavailable={entry.clockInLocationUnavailable}
                    reason={entry.clockInLocationReason}
                    distance={inDistance}
                    showDetails={showLocation}
                    unavailableLabel={technician ? copy.locationUnavailable : "Location unavailable"}
                    mapLabel={technician ? copy.location : "Map"}
                  />
                  {entry.clockOut ? (
                    <LocationLine
                      label={technician ? copy.out : "Out"}
                      lat={entry.clockOutLat}
                      lng={entry.clockOutLng}
                      accuracy={entry.clockOutAccuracy}
                      unavailable={entry.clockOutLocationUnavailable}
                      reason={entry.clockOutLocationReason}
                      distance={outDistance}
                      showDetails={showLocation}
                      unavailableLabel={technician ? copy.locationUnavailable : "Location unavailable"}
                      mapLabel={technician ? copy.location : "Map"}
                    />
                  ) : null}
                </div>
              ) : null}
              {can(accessRole(viewer), "time.approve") && entry.status === "SUBMITTED" ? (
                <div className="mt-3 flex gap-2">
                  <RunButton label="Approve" run={reviewTimeAction.bind(null, entry.id, "APPROVED", "")} />
                  <RunButton label="Reject" variant="ghost" run={reviewTimeAction.bind(null, entry.id, "REJECTED", "Needs a correction")} />
                </div>
              ) : null}
              {canEdit ? (
                <div className="mt-3 space-y-2">
                  <form
                    className="flex flex-wrap gap-1"
                    action={async (formData) => {
                      "use server";
                      await updateTimeEntryAction(entry.id, {
                        clockIn: String(formData.get("clockIn") ?? ""),
                        clockOut: String(formData.get("clockOut") ?? ""),
                        notes: String(formData.get("notes") ?? ""),
                        reason: String(formData.get("reason") ?? ""),
                      });
                    }}
                  >
                    <input type="hidden" name="clockIn" value={entry.clockIn.toISOString()} />
                    <input type="hidden" name="clockOut" value={entry.clockOut?.toISOString() ?? ""} />
                    <input name="notes" defaultValue={entry.notes} className="h-8 rounded border border-line px-2 text-xs" aria-label="Timesheet note" />
                    <input name="reason" placeholder="Reason" className="h-8 rounded border border-line px-2 text-xs" aria-label="Edit reason" />
                    <button className="text-xs text-copper" type="submit">
                      Save
                    </button>
                  </form>
                  <RunButton label="Delete" variant="ghost" confirm="Delete this timesheet entry?" run={deleteTimeEntryAction.bind(null, entry.id)} />
                </div>
              ) : null}
              {canEdit && entry.audits.length ? (
                <ul className="mt-3 space-y-1 text-xs text-stone-500">
                  {entry.audits.map((audit) => (
                    <li key={audit.id}>
                      {audit.actor.name} · {audit.action.toLowerCase()} · {formatWhen(audit.createdAt, true)}
                      {audit.reason ? ` · ${audit.reason}` : ""}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function LocationLine({
  label,
  lat,
  lng,
  accuracy,
  unavailable,
  reason,
  distance,
  showDetails,
  unavailableLabel,
  mapLabel,
}: {
  label: string;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  unavailable: boolean;
  reason: string;
  distance: number | null;
  showDetails: boolean;
  unavailableLabel: string;
  mapLabel: string;
}) {
  if (unavailable || lat == null || lng == null) {
    return (
      <p>
        {label}: <span className="font-medium text-red-700">{unavailableLabel}</span>
        {reason ? ` · ${reason}` : ""}
      </p>
    );
  }
  if (!showDetails) return <p>{label}: location recorded</p>;
  return (
    <p>
      {label}:{" "}
      <a className="text-copper" href={mapsUrl(lat, lng)} target="_blank" rel="noreferrer">
        {mapLabel}
      </a>
      {accuracy != null ? ` · ±${Math.round(accuracy)} m` : ""}
      {distance != null ? ` · ${distance.toFixed(1)} mi from job` : ""}
    </p>
  );
}
