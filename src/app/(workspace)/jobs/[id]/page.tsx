import Link from "next/link";
import { notFound } from "next/navigation";
import { ClockPanel } from "@/components/clock-panel";
import { FieldPanel } from "@/components/field-panel";
import { JobStatusForm } from "@/components/editors";
import { JobMoreMenu } from "@/components/record-menus";
import { SendAppointmentButton } from "@/components/send-appointment-button";
import { SignedApproval } from "@/components/signed-approval";
import { RunButton } from "@/components/run-button";
import { StatusBadge } from "@/components/status-badge";
import { WorqtraJobBadge } from "@/components/worqtra-job-badge";
import { TranslatedText } from "@/components/translated-text";
import { formatAddress, formatHours, formatPercent, laborCents, mapsHref, money } from "@/lib/format";
import { hoursBetween } from "@/lib/format";
import { formatWhen } from "@/lib/dates";
import { accessRole } from "@/lib/guards";
import { langOf, localeOf, messages, statusText } from "@/lib/i18n";
import { statusLabel } from "@/lib/labels";
import { can } from "@/lib/permissions";
import { translatedOrNull } from "@/lib/translate";
import { completeAndInvoiceAction, completeJobAction, invoiceFromJobAction } from "@/server/actions";
import { fieldPanelProps } from "@/server/field-view";
import { jobFinancials, getJob } from "@/server/jobs";
import { listCrew } from "@/server/schedule";
import { openTimeEntry } from "@/server/time";
import { createsBlocked } from "@/server/scope";
import { requireViewer } from "@/server/viewer";
import { loadRequestPanel } from "@/server/request-panel";
import { RequestPanel } from "@/components/request-panel";
import { JobReferences } from "@/components/job-references";
import { prisma } from "@/lib/db";

export async function generateMetadata() {
  const viewer = await requireViewer();
  const lang = viewer.role === "TECHNICIAN" ? langOf(viewer) : "en";
  return { title: viewer.role === "TECHNICIAN" ? messages(lang).job : "Job" };
}

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const { id } = await params;
  const job = await getJob(viewer, id);
  if (!job) notFound();
  const blocked = await createsBlocked(viewer);
  const financials = await jobFinancials(viewer, job.id);
  const crew = can(accessRole(viewer), "jobs.write") ? await listCrew(viewer) : [];
  const open = viewer.role === "TECHNICIAN" ? await openTimeEntry(viewer) : null;
  const address = job.property ? formatAddress(job.property) : "";
  const showMoney = can(accessRole(viewer), "invoices.view");
  const field = await fieldPanelProps(viewer, { jobId: job.id });
  const technician = viewer.role === "TECHNICIAN";
  const lang = technician ? langOf(viewer) : "en";
  const copy = messages(lang);
  const locale = localeOf(lang);
  const descriptionEs = technician ? await translatedOrNull(job.description, lang) : null;
  const requestPanel = viewer.role === "TECHNICIAN" ? null : await loadRequestPanel(viewer, job.requestId);
  const jobFieldDefs = viewer.companyId && viewer.role !== "TECHNICIAN"
    ? await prisma.documentFieldDef.findMany({ where: { companyId: viewer.companyId, appliesTo: "JOB", OR: [{ documentId: null }, { documentId: job.id }] }, orderBy: { sortOrder: "asc" } })
    : [];
  const jobFieldValues = jobFieldDefs.length
    ? await prisma.documentFieldValue.findMany({ where: { documentId: job.id, fieldId: { in: jobFieldDefs.map((field) => field.id) } } })
    : [];
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-4">
        {requestPanel ? <RequestPanel request={requestPanel} documentId={job.id} documentType="JOB" placement="phone" /> : null}
        <div className="flex items-start justify-between gap-3">
          <div>
          <p className="text-xs uppercase tracking-[0.16em] text-copper">Job #{job.number}</p>
          <h1 className="font-serif text-4xl">{job.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusBadge status={job.status} lang={lang} />
            {job.lastFieldOutcome ? <StatusBadge status={job.lastFieldOutcome} lang={lang} /> : null}
            {job.returnTripNeeded && job.lastFieldOutcome !== "RETURN_TRIP_NEEDED" ? <StatusBadge status="RETURN_TRIP_NEEDED" lang={lang} /> : null}
            {job.workOpportunity ? <WorqtraJobBadge /> : null}
            <span className="text-sm text-stone-600">{job.client.name}</span>
          </div>
          {job.workOpportunity && can(accessRole(viewer), "opportunities.manage") ? (
            <Link className="mt-2 inline-block text-sm text-copper" href={`/opportunities/${job.workOpportunity.id}`}>
              Open Worqtra message thread
            </Link>
          ) : null}
          </div>
          {can(accessRole(viewer), "jobs.write") ? <JobMoreMenu jobId={job.id} jobNumber={job.number} createsBlocked={blocked} /> : null}
        </div>
        {address ? (
          <a className="block text-sm text-copper" href={mapsHref(address)}>
            {address.replaceAll("\n", ", ")}
          </a>
        ) : null}
        {job.client.phone ? <a className="block text-sm" href={`tel:${job.client.phone}`}>{job.client.phone}</a> : null}
        {job.description ? (
          technician ? (
            <TranslatedText
              original={job.description}
              translated={descriptionEs}
              viewOriginal={copy.viewOriginal}
              viewTranslation={copy.viewTranslation}
              className="whitespace-pre-wrap text-sm text-stone-700"
            />
          ) : (
            <p className="whitespace-pre-wrap text-sm text-stone-700">{job.description}</p>
          )
        ) : null}
        {showMoney && job.estimate?.lines?.length ? (
          <section className="rounded-2xl border border-line bg-paper p-4">
            <h2 className="font-serif text-2xl">Quote lines</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {job.estimate.lines.map((line) => (
                <li key={line.id} className="flex justify-between gap-3">
                  <span>
                    {line.description} · {Number(line.quantity)}
                    {line.details?.trim() ? <span className="mt-1 block whitespace-pre-line text-stone-600">{line.details}</span> : null}
                  </span>
                  <span>{money(line.unitPriceCents)}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {job.internalNote && viewer.role !== "TECHNICIAN" ? <p className="text-sm text-stone-500">Note: {job.internalNote}</p> : null}
        <section className="rounded-2xl border border-line bg-paper p-4">
          <h2 className="font-serif text-2xl">{technician ? copy.visits : "Visits"}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {job.visits.filter((visit) => visit.status !== "CANCELED").map((visit) => (
              <li key={visit.id} className="flex justify-between gap-3">
                <span>
                  {formatWhen(visit.startsAt, true, locale)} · {visit.technician?.name ?? (technician ? copy.unassigned : "Unassigned")}
                </span>
                <span className="flex items-center gap-2">
                  {!technician && visit.status === "SCHEDULED" ? <SendAppointmentButton visitId={visit.id} /> : null}
                  <StatusBadge status={visit.status} lang={lang} />
                </span>
              </li>
            ))}
            {job.visits.length === 0 ? <li className="text-stone-500">{technician ? copy.nothingScheduled : "Nothing scheduled. Add a visit from the schedule."}</li> : null}
          </ul>
        </section>
        <FieldPanel jobId={job.id} {...field} />
        {viewer.role !== "TECHNICIAN" ? (
          <SignedApproval name={job.signedByName} signedAt={job.signedAt} signatureData={job.signatureData} />
        ) : null}
        {showMoney && financials ? (
          <section className="rounded-2xl border border-line bg-paper p-4">
            <h2 className="font-serif text-2xl">Profit on this job</h2>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <Stat label="Invoiced" value={money(financials.invoicedCents)} />
              <Stat label="Collected" value={money(financials.collectedCents)} />
              <Stat label="Labor" value={money(financials.laborCents)} />
              <Stat label="Expenses" value={money(financials.expenseCents)} />
              <Stat label="Profit" value={money(financials.profitCents)} />
              <Stat label="Margin" value={formatPercent(financials.margin)} />
            </dl>
          </section>
        ) : null}
        {viewer.role === "TECHNICIAN" ? (
          <section>
            <h2 className="mb-2 font-serif text-2xl">{copy.yourTime}</h2>
            <ul className="space-y-1 text-sm">
              {job.timeEntries
                .filter((entry) => entry.userId === viewer.userId)
                .map((entry) => (
                  <li key={entry.id}>
                    {formatWhen(entry.clockIn, true, locale)} · {entry.clockOut ? `${formatHours(hoursBetween(entry.clockIn, entry.clockOut))} ${copy.hrs}` : copy.open} · {statusText(lang, entry.status, statusLabel(entry.status))}
                  </li>
                ))}
            </ul>
          </section>
        ) : (
          <section className="text-sm">
            <h2 className="font-serif text-2xl">Labor</h2>
            <ul className="mt-2 space-y-1">
              {job.timeEntries.map((entry) => (
                <li key={entry.id}>
                  {entry.user.name} · {entry.clockOut ? formatHours(hoursBetween(entry.clockIn, entry.clockOut)) : "open"} hrs · {entry.status}
                  {entry.status === "APPROVED" && entry.clockOut
                    ? ` · ${money(laborCents(hoursBetween(entry.clockIn, entry.clockOut), entry.user.hourlyCostCents))}`
                    : ""}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <aside className="space-y-4">
        {requestPanel ? <RequestPanel request={requestPanel} documentId={job.id} documentType="JOB" placement="desktop" /> : null}
        {viewer.role === "TECHNICIAN" ? (
          <ClockPanel
            open={open ? { clockIn: open.clockIn.toISOString(), jobTitle: open.job?.title ?? null } : null}
            copy={copy}
            requireLocation={job.company?.requireClockLocation !== false}
          />
        ) : null}
        {can(accessRole(viewer), "jobs.write") ? (
          <JobReferences
            jobId={job.id}
            clientWorkOrder={job.clientWorkOrder}
            fields={jobFieldDefs.map((field) => ({
              id: field.id,
              label: field.label,
              documentId: field.documentId,
              value: jobFieldValues.find((value) => value.fieldId === field.id)?.value ?? "",
            }))}
          />
        ) : null}
        {can(accessRole(viewer), "jobs.write") ? (
          <div className="rounded-2xl border border-line bg-paper p-4">
            <JobStatusForm
              jobId={job.id}
              status={job.status}
              assignedTo={job.assignedTechnicianId}
              note={job.internalNote}
              people={crew.map((person) => ({ id: person.id, name: person.name }))}
            />
            <div className="mt-3 flex flex-col gap-2">
              {job.status !== "COMPLETED" && job.status !== "CANCELED" ? (
                <RunButton label="Mark job completed" run={completeJobAction.bind(null, job.id)} />
              ) : null}
              {!blocked && job.status !== "CANCELED" ? (
                <RunButton label="Complete & create invoice" run={completeAndInvoiceAction.bind(null, job.id)} hrefPrefix="/invoices/" />
              ) : null}
              {blocked ? null : <RunButton label="Create invoice" run={invoiceFromJobAction.bind(null, job.id)} hrefPrefix="/invoices/" hrefSuffix="/edit" />}
            </div>
            {job.estimate ? (
              <Link className="mt-3 block text-sm text-copper" href={`/estimates/${job.estimate.id}`}>
                Quote #{job.estimate.number}
              </Link>
            ) : null}
            {job.request ? (
              <Link className="mt-2 block text-sm text-copper" href={`/requests/${job.request.id}`}>
                Converted from request
              </Link>
            ) : null}
            <Link className="mt-2 block text-sm text-copper" href="/schedule">
              Open the schedule
            </Link>
          </div>
        ) : null}
        {showMoney ? (
          <div className="rounded-2xl border border-line bg-paper p-4 text-sm">
            <h2 className="font-serif text-xl">Invoices</h2>
            <ul className="mt-2 space-y-1">
              {job.invoices.map((invoice) => (
                <li key={invoice.id}>
                  <Link className="text-copper" href={`/invoices/${invoice.id}`}>
                    {invoice.number}
                  </Link>{" "}
                  · {money(invoice.balanceCents)} due
                </li>
              ))}
              {job.invoices.length === 0 ? <li className="text-stone-500">Not invoiced.</li> : null}
            </ul>
          </div>
        ) : null}
      </aside>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-stone-500">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
