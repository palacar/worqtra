import { prisma } from "@/lib/db";
import { formatAddress } from "@/lib/format";
import { assertCan, assertCompany, type Viewer } from "@/lib/guards";
import { numberScheduleVisits, propertyAddressQuery } from "@/lib/schedule-map";
import { rememberPropertyLocation } from "@/server/geocode";
import { listVisits } from "@/server/schedule";
import { companyIsSuspended } from "@/server/scope";

export type ScheduleMapStop = {
  id: string;
  number: number;
  startsAt: string;
  endsAt: string;
  title: string;
  clientName: string;
  address: string;
  technicianNames: string[];
  technicianColor: string;
  status: string;
  completed: boolean;
  href: string;
  lat: number | null;
  lng: number | null;
};

export async function listScheduleMap(viewer: Viewer, dateKey: string, technicianId?: string) {
  const companyId = assertCompany(viewer);
  assertCan(viewer, "schedule.view");
  const visits = await listVisits(viewer, dateKey, dateKey, technicianId);
  const filtered = viewer.role === "TECHNICIAN" || Boolean(technicianId);
  const numbered = numberScheduleVisits(
    visits.map((visit) => ({ ...visit, technicianId: visit.technicianId })),
    filtered,
  );
  const suspended = await companyIsSuspended(companyId);
  const stops: ScheduleMapStop[] = [];

  for (const visit of numbered) {
    const property = visit.job?.property ?? visit.request?.property ?? null;
    const title = visit.job?.title ?? visit.request?.title ?? "Visit";
    const clientName = visit.job?.client.name ?? visit.request?.client.name ?? "";
    const address = property ? formatAddress({ ...property, line2: property.unit || property.line2 }).replaceAll("\n", ", ") : "";
    let lat = property?.latitude ?? null;
    let lng = property?.longitude ?? null;
    const query = property ? propertyAddressQuery(property) : "";
    const cacheFresh = Boolean(property && property.geocodeQuery === query && (property.geocodeStatus === "OK" || property.geocodeStatus === "FAILED"));
    if (property && query && !cacheFresh && !suspended) {
      const hit = await rememberPropertyLocation(property.id);
      lat = hit?.lat ?? null;
      lng = hit?.lng ?? null;
    } else if (cacheFresh && property?.geocodeStatus !== "OK") {
      lat = null;
      lng = null;
    }
    const names = [visit.technician?.name].filter((name): name is string => Boolean(name));
    stops.push({
      id: visit.id,
      number: visit.number,
      startsAt: visit.startsAt.toISOString(),
      endsAt: visit.endsAt.toISOString(),
      title,
      clientName,
      address,
      technicianNames: names,
      technicianColor: visit.technician?.color || "#0f172a",
      status: visit.status,
      completed: visit.status === "COMPLETED",
      href: visit.jobId ? `/jobs/${visit.jobId}` : visit.requestId ? `/requests/${visit.requestId}` : "/schedule",
      lat,
      lng,
    });
  }

  return {
    dateKey,
    stops,
    mapped: stops.filter((stop) => stop.lat != null && stop.lng != null),
    unmapped: stops.filter((stop) => stop.lat == null || stop.lng == null),
  };
}

export async function propertyGeocodeState(propertyId: string) {
  return prisma.property.findUnique({
    where: { id: propertyId },
    select: { latitude: true, longitude: true, geocodeQuery: true, geocodeStatus: true },
  });
}
