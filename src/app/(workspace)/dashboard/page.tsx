import Link from "next/link";
import { ClockPanel } from "@/components/clock-panel";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { WorqtraJobBadge } from "@/components/worqtra-job-badge";
import { formatAddress, formatHours, mapsHref, money } from "@/lib/format";
import { formatTimeFromMinutes, formatWhen, zonedParts } from "@/lib/dates";
import { langOf, localeOf, messages } from "@/lib/i18n";
import { assignableJobs } from "@/server/time";
import { getDashboard } from "@/server/dashboard";
import { recentClientActivity } from "@/server/portal";
import { requireViewer } from "@/server/viewer";

export async function generateMetadata() {
  const viewer = await requireViewer();
  const lang = viewer.role === "TECHNICIAN" ? langOf(viewer) : "en";
  return { title: messages(lang).today };
}

export default async function DashboardPage() {
  const viewer = await requireViewer();
  const data = await getDashboard(viewer);
  const activity = viewer.role === "TECHNICIAN" ? null : await recentClientActivity(viewer);
  const jobs = await assignableJobs(viewer);
  const lang = viewer.role === "TECHNICIAN" ? langOf(viewer) : "en";
  const copy = messages(lang);
  const locale = localeOf(lang);
  const hour = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", hourCycle: "h23" }).format(new Date());
  const greeting =
    Number(hour) < 12 ? copy.goodMorning : Number(hour) < 17 ? copy.goodAfternoon : copy.goodEvening;

  return (
    <div>
      <PageHeader
        eyebrow={data.company?.name}
        title={`${greeting}, ${viewer.name.split(" ")[0]}`}
        description={
          viewer.role === "TECHNICIAN"
            ? copy.todaySubtitle
            : "Estimates waiting on a yes, visits on the board, and money still out."
        }
      />
      {viewer.role === "TECHNICIAN" ? (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <ClockPanel
            open={data.openClock ? { clockIn: data.openClock.clockIn.toISOString(), jobTitle: data.openClock.job?.title ?? null } : null}
            jobs={jobs.map((job) => ({ id: job.id, label: `${job.number} · ${job.title}` }))}
            copy={copy}
            requireLocation={data.company?.requireClockLocation !== false}
          />
          <section className="rounded-2xl border border-line bg-paper p-5">
            <h2 className="font-serif text-2xl">{copy.todaysVisits}</h2>
            <VisitList visits={data.visits} locale={locale} copy={copy} />
            <p className="mt-4 text-sm text-stone-500">
              {formatHours(data.weekHours)} {copy.hoursLogged}
            </p>
          </section>
        </div>
      ) : (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <WorkflowCard label="Requests" value={String(data.metrics.openRequests)} hint="Open before a quote" href="/requests" accent="#0369a1" />
            <WorkflowCard label="Estimates" value={String(data.metrics.openEstimates)} hint="Drafts and waiting" href="/estimates" accent="#9a3412" />
            <WorkflowCard label="Jobs" value={String(data.metrics.openJobs)} hint="Scheduled or underway" href="/jobs" accent="#1f6b4a" />
            <WorkflowCard label="Invoices" value={String(data.metrics.openInvoices)} hint="Still unpaid" href="/invoices" accent="#4338ca" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Metric label="Outstanding" value={money(data.metrics.outstandingCents)} href="/bookkeeping" />
            <Metric label="Overdue invoices" value={String(data.metrics.overdueCount)} href="/invoices" />
            <Metric label="Estimates waiting" value={String(data.metrics.estimatesWaiting)} href="/estimates" />
            <Metric label="Visits today" value={String(data.metrics.visitsToday)} href="/schedule" />
            <Metric label="Hours, 7 days" value={formatHours(data.metrics.weekHours)} href="/timesheets" />
            <Metric label="Needs approval" value={String(data.metrics.pendingApprovals)} href="/timesheets" />
          </div>
          {activity ? (
            <section className="mt-6 rounded-xl border border-[#e2e8f0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <h2 className="font-serif text-2xl text-[#0f172a]">Client activity</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {activity.messages.map((message) => (
                  <li key={message.id} className="flex items-start justify-between gap-3">
                    <Link href={`/estimates/${message.estimate.id}`} className="hover:text-copper">
                      {message.client.name} · {message.estimate.number}: {message.body}
                    </Link>
                    {message.officeReadAt ? null : <span className="shrink-0 text-xs font-medium text-copper">Unread</span>}
                  </li>
                ))}
                {activity.signed.map((estimate) => (
                  <li key={estimate.id}>
                    <Link href={`/estimates/${estimate.id}`} className="hover:text-copper">
                      {estimate.client.name} signed {estimate.number}
                      {estimate.signedByName ? ` as ${estimate.signedByName}` : ""}
                    </Link>
                  </li>
                ))}
                {activity.messages.length === 0 && activity.signed.length === 0 ? (
                  <li className="text-[#64748b]">No client messages or signatures yet.</li>
                ) : null}
              </ul>
            </section>
          ) : null}
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-line bg-paper p-5">
              <h2 className="font-serif text-2xl">On the schedule today</h2>
              <VisitList visits={data.visits} locale="en-US" copy={messages("en")} />
            </section>
            <section className="space-y-4">
              <div className="rounded-2xl border border-line bg-paper p-5">
                <h2 className="font-serif text-2xl">Overdue</h2>
                {data.overdue.length === 0 ? <p className="mt-2 text-sm text-stone-500">Nothing past due.</p> : null}
                <ul className="mt-3 space-y-2">
                  {data.overdue.map((invoice) => (
                    <li key={invoice.id} className="flex items-center justify-between gap-3 text-sm">
                      <Link href={`/invoices/${invoice.id}`} className="hover:text-copper">
                        {invoice.number} · {invoice.client.name}
                      </Link>
                      <span>{money(invoice.balanceCents)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-line bg-paper p-5">
                <h2 className="font-serif text-2xl">Estimates out</h2>
                <ul className="mt-3 space-y-2">
                  {data.estimates.map((estimate) => (
                    <li key={estimate.id} className="flex items-center justify-between gap-3 text-sm">
                      <Link href={`/estimates/${estimate.id}`} className="hover:text-copper">
                        {estimate.number} · {estimate.client.name}
                      </Link>
                      <StatusBadge status={estimate.status} />
                    </li>
                  ))}
                  {data.estimates.length === 0 ? <li className="text-sm text-stone-500">No estimates are waiting on a client.</li> : null}
                </ul>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function WorkflowCard({
  label,
  value,
  hint,
  href,
  accent,
}: {
  label: string;
  value: string;
  hint: string;
  href: string;
  accent: string;
}) {
  return (
    <Link
      href={href}
      className="overflow-hidden rounded-xl border border-[#e2e8f0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-slate-300"
    >
      <span className="block h-[3px]" style={{ background: accent }} />
      <span className="block p-4">
        <span className="block text-xs font-medium uppercase tracking-[0.14em] text-[#64748b]">{label}</span>
        <span className="mt-1 block font-serif text-3xl text-[#0f172a]">{value}</span>
        <span className="mt-1 block text-sm text-[#64748b]">{hint}</span>
      </span>
    </Link>
  );
}

function Metric({ label, value, href }: { label: string; value: string; href: string }) {
  return (
    <Link href={href} className="rounded-xl border border-[#e2e8f0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-slate-300">
      <p className="text-xs uppercase tracking-[0.14em] text-[#64748b]">{label}</p>
      <p className="mt-1 font-serif text-3xl text-[#0f172a]">{value}</p>
    </Link>
  );
}

function VisitList({
  visits,
  locale,
  copy,
}: {
  visits: {
    id: string;
    startsAt: Date;
    endsAt: Date;
    technician: { name: string } | null;
    job: { id: string; title: string; client: { name: string }; property: { line1: string; city: string; state: string; postalCode: string } | null; workOpportunity?: { id: string } | null } | null;
    request: { id: string; title: string; client: { name: string }; property: { line1: string; city: string; state: string; postalCode: string } | null } | null;
  }[];
  locale: string;
  copy: ReturnType<typeof messages>;
}) {
  if (visits.length === 0) return <p className="mt-3 text-sm text-stone-500">{copy.noVisits}</p>;
  return (
    <ul className="mt-3 space-y-3">
      {visits.map((visit) => {
        const place = visit.job ?? visit.request;
        const address = place?.property ? formatAddress(place.property) : "";
        const href = visit.job ? `/jobs/${visit.job.id}` : visit.request ? `/requests/${visit.request.id}` : "/schedule";
        return (
          <li key={visit.id} className="rounded-xl border border-line p-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Link href={href} className="font-medium hover:text-copper">
                  {place?.title ?? copy.scheduledVisit}
                </Link>
                {visit.job?.workOpportunity ? <WorqtraJobBadge className="ml-2" /> : null}
                <p className="text-sm text-stone-600">
                  {place?.client.name ?? copy.client} · {visit.technician?.name ?? copy.unassigned}
                </p>
                <p className="text-sm text-stone-500">
                  {formatWhen(visit.startsAt, false, locale)} · {formatTimeFromMinutes(zonedParts(visit.startsAt).minutes, locale)} – {formatTimeFromMinutes(zonedParts(visit.endsAt).minutes, locale)}
                </p>
              </div>
            </div>
            {address ? (
              <a className="mt-2 block text-sm text-copper" href={mapsHref(address)}>
                {address.replaceAll("\n", ", ")}
              </a>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
