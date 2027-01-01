export type MapVisitInput = {
  id: string;
  startsAt: Date | string;
  technicianId: string | null;
};

export function sortVisitsByStart<T extends MapVisitInput>(visits: T[]) {
  return [...visits].sort((a, b) => {
    const delta = new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
    return delta || a.id.localeCompare(b.id);
  });
}

export function numberScheduleVisits<T extends MapVisitInput>(visits: T[], perTechnician: boolean) {
  const sorted = sortVisitsByStart(visits);
  if (!perTechnician) return sorted.map((visit, index) => ({ ...visit, number: index + 1 }));
  const counts = new Map<string, number>();
  return sorted.map((visit) => {
    const key = visit.technicianId ?? "unassigned";
    const number = (counts.get(key) ?? 0) + 1;
    counts.set(key, number);
    return { ...visit, number };
  });
}

export function propertyAddressQuery(property: {
  line1?: string | null;
  unit?: string | null;
  line2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
}) {
  return [property.line1, property.unit || property.line2, property.city, property.state, property.postalCode]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(", ");
}

export function directionsHref(address: string, apple = false) {
  const destination = encodeURIComponent(address.replaceAll("\n", ", "));
  return apple ? `https://maps.apple.com/?daddr=${destination}` : `https://www.google.com/maps/dir/?api=1&destination=${destination}`;
}
