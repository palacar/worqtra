"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

type LocationPayload = {
  lat?: number | null;
  lng?: number | null;
  accuracy?: number | null;
  capturedAt?: string | null;
  unavailableReason?: string | null;
};

const PENDING_KEY = "worqtra-pending-punch";

async function readLocation(): Promise<LocationPayload> {
  if (!navigator.geolocation) return { unavailableReason: "Geolocation is not available on this device." };
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
          capturedAt: new Date(position.timestamp).toISOString(),
        }),
      (error) => resolve({ unavailableReason: error.message || "Location permission denied or unavailable." }),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 },
    );
  });
}

export function ClockPanel({
  open,
  jobs,
  copy,
  requireLocation = true,
}: {
  open: { clockIn: string; jobTitle: string | null } | null;
  jobs: { id: string; label: string }[];
  copy?: {
    notClockedIn: string;
    onTheClock: string;
    ready: string;
    clockIn: string;
    clockOut: string;
    noJob: string;
    shiftNote: string;
    locationRequired?: string;
    locationHelp?: string;
    locationRetry?: string;
    locationGetting?: string;
    clockedIn?: string;
    clockedOut?: string;
  };
  requireLocation?: boolean;
}) {
  const labels = {
    notClockedIn: "Not clocked in",
    onTheClock: "On the clock",
    ready: "Ready",
    clockIn: "Clock in",
    clockOut: "Clock out",
    noJob: "No job",
    shiftNote: "Note for this shift",
    locationRequired: "Location is required to clock in or out.",
    locationHelp:
      "Enable Location for this browser or home-screen app, then retry. On iPhone: Settings > Privacy & Security > Location Services, then allow Location for Safari or this app. On Android: Settings > Location, then allow Location for Chrome or this app.",
    locationRetry: "Retry",
    locationGetting: "Getting location…",
    clockedIn: "Clocked in",
    clockedOut: "Clocked out",
    ...copy,
  };
  const router = useRouter();
  const jobRef = useRef<HTMLSelectElement>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const raw = window.localStorage.getItem(PENDING_KEY);
    if (!raw) return;
    void submitPunch(JSON.parse(raw) as { action: "in" | "out"; jobId?: string | null; notes?: string });
    // Retry a punch that failed while offline.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const elapsed = open && now ? Math.max(0, Math.floor((now - new Date(open.clockIn).getTime()) / 1000)) : 0;
  const hh = String(Math.floor(elapsed / 3600)).padStart(2, "0");
  const mm = String(Math.floor((elapsed % 3600) / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  async function submitPunch(punch: { action: "in" | "out"; jobId?: string | null; notes?: string }) {
    setPending(true);
    setError(null);
    setHelp(false);
    setToast(labels.locationGetting);
    const location = await readLocation();
    if (requireLocation && (location.lat == null || location.lng == null)) {
      setPending(false);
      setToast(null);
      setError(labels.locationRequired);
      setHelp(true);
      return;
    }
    try {
      const response = await fetch("/api/time/clock", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...punch, ...location }),
      });
      const body = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !body.ok) {
        setError(body.error ?? labels.locationRequired);
        setHelp(Boolean(body.error?.toLowerCase().includes("location")));
        setToast(null);
        setPending(false);
        return;
      }
      window.localStorage.removeItem(PENDING_KEY);
      setToast(punch.action === "in" ? labels.clockedIn : labels.clockedOut);
      setPending(false);
      router.refresh();
    } catch {
      window.localStorage.setItem(PENDING_KEY, JSON.stringify(punch));
      setError("The punch could not be saved. Retrying when the connection returns.");
      setToast(null);
      setPending(false);
      window.setTimeout(() => void submitPunch(punch), 4000);
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-ink p-5 text-sand">
      <p className="text-xs uppercase tracking-[0.16em] text-stone-400">{open ? labels.onTheClock : labels.notClockedIn}</p>
      <p className="mt-1 font-serif text-4xl text-white">{open ? `${hh}:${mm}:${ss}` : labels.ready}</p>
      {open?.jobTitle ? <p className="mt-1 text-sm text-stone-300">{open.jobTitle}</p> : null}
      {open ? (
        <div className="mt-4 space-y-2">
          <input
            className="h-10 w-full rounded-lg border border-white/10 bg-white/10 px-3 text-sm text-white"
            placeholder={labels.shiftNote}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
          <Button type="button" onClick={() => void submitPunch({ action: "out", notes })} disabled={pending}>
            {labels.clockOut}
          </Button>
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          <select ref={jobRef} defaultValue={jobs[0]?.id ?? ""} className="h-10 w-full rounded-lg border border-white/10 bg-white/10 px-3 text-sm">
            <option value="">{labels.noJob}</option>
            {jobs.map((job) => (
              <option key={job.id} value={job.id}>
                {job.label}
              </option>
            ))}
          </select>
          <Button type="button" onClick={() => void submitPunch({ action: "in", jobId: jobRef.current?.value || null })} disabled={pending}>
            {labels.clockIn}
          </Button>
        </div>
      )}
      {toast ? <p className="mt-2 text-sm text-emerald-200">{toast}</p> : null}
      {error ? <p className="mt-2 text-sm text-rose-200">{error}</p> : null}
      {help ? (
        <div className="mt-2 space-y-2">
          <p className="text-sm text-stone-200">{labels.locationHelp}</p>
          <Button type="button" variant="outline" onClick={() => void submitPunch(open ? { action: "out", notes } : { action: "in", jobId: jobRef.current?.value || null })}>
            {labels.locationRetry}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
