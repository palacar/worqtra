import { prisma } from "@/lib/db";
import { propertyAddressQuery } from "@/lib/schedule-map";

export type GeocodeHit = { lat: number; lng: number } | null;
export type GeocodeTransport = (query: string) => Promise<GeocodeHit>;

const USER_AGENT = "WorqtraScheduleMap/1.0 (schedule map; https://worqtra.com)";
const addressCache = new Map<string, GeocodeHit>();
let transport: GeocodeTransport | null = null;
let chain = Promise.resolve();
let lastRequestAt = 0;

export function setGeocodeTransport(next: GeocodeTransport | null) {
  transport = next;
}

function networkGeocodeEnabled() {
  if (transport) return true;
  if (process.env.GEOCODE_DISABLED === "1") return false;
  if (process.env.npm_lifecycle_event === "test") return false;
  return true;
}

async function nominatimSearch(query: string): Promise<GeocodeHit> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("q", query);
  const response = await fetch(url, {
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) throw new Error(`Geocoder returned ${response.status}`);
  const rows = (await response.json()) as { lat?: string; lon?: string }[];
  const lat = Number(rows[0]?.lat);
  const lng = Number(rows[0]?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function enqueue<T>(work: () => Promise<T>) {
  const run = chain.then(work, work);
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function lookup(query: string) {
  return enqueue(async () => {
    const wait = Math.max(0, 1100 - (Date.now() - lastRequestAt));
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    lastRequestAt = Date.now();
    const active = transport ?? nominatimSearch;
    return active(query);
  });
}

export async function geocodeAddress(address: string) {
  const key = address.trim().toLowerCase();
  if (!key) return null;
  if (addressCache.has(key)) return addressCache.get(key) ?? null;
  if (!networkGeocodeEnabled()) return null;
  try {
    const point = await lookup(address);
    addressCache.set(key, point);
    return point;
  } catch {
    addressCache.set(key, null);
    return null;
  }
}

export async function rememberPropertyLocation(propertyId: string, options?: { persist?: boolean }) {
  const property = await prisma.property.findUnique({ where: { id: propertyId } });
  if (!property) return null;
  const query = propertyAddressQuery(property);
  if (!query) return null;
  const cached = property.geocodeQuery === query && (property.geocodeStatus === "OK" || property.geocodeStatus === "FAILED");
  if (cached) {
    if (property.geocodeStatus === "OK" && property.latitude != null && property.longitude != null) {
      return { lat: property.latitude, lng: property.longitude };
    }
    return null;
  }
  if (!networkGeocodeEnabled()) return null;
  if (options?.persist === false) return null;

  const fallbacks = [
    query,
    propertyAddressQuery({ ...property, postalCode: "" }),
    [property.line1, property.city, property.state].filter(Boolean).join(", "),
  ].filter((item, index, all) => item && all.indexOf(item) === index);

  let hit: GeocodeHit = null;
  try {
    for (const candidate of fallbacks) {
      hit = await lookup(candidate);
      if (hit) break;
    }
  } catch {
    return null;
  }

  await prisma.property.update({
    where: { id: property.id },
    data: hit
      ? {
          latitude: hit.lat,
          longitude: hit.lng,
          geocodeQuery: query,
          geocodeStatus: "OK",
          geocodedAt: new Date(),
        }
      : {
          latitude: null,
          longitude: null,
          geocodeQuery: query,
          geocodeStatus: "FAILED",
          geocodedAt: new Date(),
        },
  });
  return hit;
}

export async function queuePropertyGeocode(propertyId: string) {
  try {
    await rememberPropertyLocation(propertyId);
  } catch {
    // A failed lookup should not block saving the property.
  }
}
