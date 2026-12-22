import { notFound } from "next/navigation";
import { PortalSearch } from "@/components/portal-search";
import { formatWhen } from "@/lib/dates";
import { portalAddress } from "@/lib/portal-format";
import { getPortalDashboard } from "@/server/portal";

export const metadata = { title: "Appointments" };

export default async function PortalAppointmentsPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await getPortalDashboard(token);
  if (!data) notFound();
  const now = new Date();
  const upcoming = data.visits.filter((visit) => visit.endsAt >= now);
  const past = data.visits.filter((visit) => visit.endsAt < now).reverse();
  return (
    <div>
      <h1 className="font-serif text-3xl">Your appointments</h1>
      <p className="mt-1 mb-4 text-sm text-[#64748b]">Upcoming and past visits at your properties.</p>
      <PortalSearch placeholder="Search address, title, or work order number" />
      <AppointmentGroup title="Upcoming" visits={upcoming} />
      <AppointmentGroup title="Past" visits={past} />
      {data.visits.length === 0 ? <p className="text-sm text-[#64748b]">No appointments yet.</p> : null}
      <p data-portal-empty hidden className="text-sm text-[#64748b]">
        No appointments match that search.
      </p>
    </div>
  );
}

function AppointmentGroup({
  title,
  visits,
}: {
  title: string;
  visits: {
    id: string;
    startsAt: Date;
    endsAt: Date;
    job: { number: string; title: string; property: { line1: string; line2: string; city: string; state: string; postalCode: string } | null } | null;
    request: { number: string; title: string; property: { line1: string; line2: string; city: string; state: string; postalCode: string } | null } | null;
  }[];
}) {
  if (visits.length === 0) return null;
  return (
    <section className="mb-6">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.14em] text-[#64748b]">{title}</h2>
      <ul className="space-y-3">
        {visits.map((visit) => {
          const place = visit.job ?? visit.request;
          const address = portalAddress(place?.property);
          const workOrder = visit.job?.number ?? visit.request?.number ?? "";
          return (
            <li
              key={visit.id}
              data-portal-card
              data-search={`${workOrder} ${place?.title ?? ""} ${address}`}
              className="rounded-xl border border-[#e2e8f0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            >
              <p className="font-medium">{formatWhen(visit.startsAt)}</p>
              <p className="mt-1 text-sm text-[#0f172a]">
                {formatWhen(visit.startsAt, true)} – {formatWhen(visit.endsAt, true)}
              </p>
              <p className="mt-1 text-sm text-[#64748b]">{address}</p>
              {place ? (
                <p className="mt-1 text-sm text-[#64748b]">
                  {workOrder} · {place.title}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
