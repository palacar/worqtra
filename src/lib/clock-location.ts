export type ClockLocationInput = {
  lat?: number | null;
  lng?: number | null;
  accuracy?: number | null;
  capturedAt?: string | null;
  unavailableReason?: string | null;
};

export type StoredClockLocation = {
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  capturedAt: Date | null;
  unavailable: boolean;
  reason: string;
};

export function parseClockLocation(input?: ClockLocationInput | null): StoredClockLocation {
  const lat = typeof input?.lat === "number" ? input.lat : Number(input?.lat);
  const lng = typeof input?.lng === "number" ? input.lng : Number(input?.lng);
  const valid = Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
  if (valid) {
    const accuracy = typeof input?.accuracy === "number" && Number.isFinite(input.accuracy) ? input.accuracy : null;
    const capturedAt = input?.capturedAt ? new Date(input.capturedAt) : new Date();
    return {
      lat,
      lng,
      accuracy,
      capturedAt: Number.isNaN(capturedAt.getTime()) ? new Date() : capturedAt,
      unavailable: false,
      reason: "",
    };
  }
  return {
    lat: null,
    lng: null,
    accuracy: null,
    capturedAt: null,
    unavailable: true,
    reason: input?.unavailableReason?.trim() || "Location unavailable",
  };
}

export function mapsUrl(lat: number, lng: number) {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

export function milesBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 3958.8 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
