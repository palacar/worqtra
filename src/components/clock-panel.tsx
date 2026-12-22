"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { clockInAction, clockOutAction } from "@/server/actions";
import { Button } from "@/components/ui/button";

export function ClockPanel({
  open,
  jobs,
  copy,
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
  };
}) {
  const labels = copy ?? {
    notClockedIn: "Not clocked in",
    onTheClock: "On the clock",
    ready: "Ready",
    clockIn: "Clock in",
    clockOut: "Clock out",
    noJob: "No job",
    shiftNote: "Note for this shift",
  };
  const router = useRouter();
  const jobRef = useRef<HTMLSelectElement>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const elapsed = open && now ? Math.max(0, Math.floor((now - new Date(open.clockIn).getTime()) / 1000)) : 0;
  const hh = String(Math.floor(elapsed / 3600)).padStart(2, "0");
  const mm = String(Math.floor((elapsed % 3600) / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  async function clockIn() {
    setPending(true);
    const result = await clockInAction(jobRef.current?.value || null);
    setPending(false);
    if (!result.ok) setError(result.error);
    else router.refresh();
  }

  async function clockOut() {
    setPending(true);
    const result = await clockOutAction(notes);
    setPending(false);
    if (!result.ok) setError(result.error);
    else router.refresh();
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
          <Button type="button" onClick={clockOut} disabled={pending}>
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
          <Button type="button" onClick={clockIn} disabled={pending}>
            {labels.clockIn}
          </Button>
        </div>
      )}
      {error ? <p className="mt-2 text-sm text-rose-200">{error}</p> : null}
    </div>
  );
}
