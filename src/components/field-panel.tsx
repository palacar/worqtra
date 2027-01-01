"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { addFieldNoteAction, deleteFieldPhotoAction } from "@/server/field-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TranslatedText } from "@/components/translated-text";
import { messages, photoCategoryText, type Lang } from "@/lib/i18n";

type CheckIn = {
  id: string;
  checkInAt: string;
  checkOutAt: string | null;
  checkInAtIso: string;
  checkOutAtIso: string;
  checkInNote: string;
  checkOutNote: string;
  userName: string;
  outcome: string | null;
  outcomeLabel: string;
  audits: { id: string; label: string }[];
};

type LocationPayload = {
  lat?: number | null;
  lng?: number | null;
  accuracy?: number | null;
  capturedAt?: string | null;
  unavailableReason?: string | null;
};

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

function formatTimer(startedAt: string, now: number | null) {
  if (!now) return "00:00:00";
  const elapsed = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
  const hh = String(Math.floor(elapsed / 3600)).padStart(2, "0");
  const mm = String(Math.floor((elapsed % 3600) / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

type Note = { id: string; body: string; translated?: string | null; createdAt: string; userName: string };

type Photo = {
  id: string;
  category: string;
  categoryLabel: string;
  caption: string;
  createdAt: string;
  userName: string;
};

export function FieldPanel({
  jobId,
  requestId,
  openCheckIn,
  openCheckInAt,
  jobTimeHours = 0,
  clockedIn = true,
  requireLocation = true,
  requireClockInBeforeJobCheckIn = false,
  checkIns,
  notes,
  photos,
  canDelete,
  canEditCheckIns = false,
  lang = "en",
  copy,
}: {
  jobId?: string;
  requestId?: string;
  openCheckIn: boolean;
  openCheckInAt?: string | null;
  jobTimeHours?: number;
  clockedIn?: boolean;
  requireLocation?: boolean;
  requireClockInBeforeJobCheckIn?: boolean;
  checkIns: CheckIn[];
  notes: Note[];
  photos: Photo[];
  canDelete: boolean;
  canEditCheckIns?: boolean;
  lang?: Lang;
  copy?: ReturnType<typeof messages>;
}) {
  const labels = copy ?? messages(lang);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState("");
  const [now, setNow] = useState<number | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const viewing = viewerIndex == null ? null : photos[viewerIndex] ?? null;
  const blockedByClock = !openCheckIn && requireClockInBeforeJobCheckIn && !clockedIn;

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (viewerIndex == null) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setViewerIndex(null);
      if (event.key === "ArrowRight") setViewerIndex((index) => (index == null ? index : (index + 1) % photos.length));
      if (event.key === "ArrowLeft") setViewerIndex((index) => (index == null ? index : (index - 1 + photos.length) % photos.length));
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [viewerIndex, photos.length]);

  async function post(form: FormData) {
    setPending(true);
    setError(null);
    if (jobId) form.set("jobId", jobId);
    if (requestId) form.set("requestId", requestId);
    const intent = String(form.get("intent") ?? "");
    if (intent === "check-in" || intent === "check-out") {
      const location = await readLocation();
      if (requireLocation && (location.lat == null || location.lng == null)) {
        setPending(false);
        setError(labels.locationRequired);
        return;
      }
      if (location.lat != null) form.set("lat", String(location.lat));
      if (location.lng != null) form.set("lng", String(location.lng));
      if (location.accuracy != null) form.set("accuracy", String(location.accuracy));
      if (location.capturedAt) form.set("capturedAt", location.capturedAt);
      if (location.unavailableReason) form.set("unavailableReason", location.unavailableReason);
    }
    const response = await fetch("/api/field/photos", { method: "POST", body: form });
    const data = (await response.json()) as { error?: string };
    setPending(false);
    if (!response.ok) {
      setError(data.error || labels.saveFailed);
      return;
    }
    router.refresh();
  }

  async function clockInNow() {
    setPending(true);
    setError(null);
    const location = await readLocation();
    if (requireLocation && (location.lat == null || location.lng == null)) {
      setPending(false);
      setError(labels.locationRequired);
      return;
    }
    const response = await fetch("/api/time/clock", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "in", ...location }),
    });
    const data = (await response.json()) as { ok?: boolean; error?: string };
    setPending(false);
    if (!response.ok || !data.ok) {
      setError(data.error || labels.saveFailed);
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-4" id="check-in">
      <section className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="font-serif text-2xl">{openCheckIn ? labels.checkedIn : labels.checkIn}</h2>
        <p className="mt-1 text-sm text-stone-600">
          {openCheckIn ? labels.checkedInHelp : labels.checkInHelp}
        </p>
        <p className="mt-2 text-sm text-stone-600">
          {labels.jobTimeTotal}: {jobTimeHours.toFixed(2)} {labels.hrs}
        </p>
        {openCheckInAt ? <p className="mt-2 font-serif text-3xl">{formatTimer(openCheckInAt, now)}</p> : null}
        {blockedByClock ? (
          <div className="mt-3 space-y-2">
            <p className="text-sm text-stone-700">{labels.clockInRequired}</p>
            <Button type="button" onClick={() => void clockInNow()} disabled={pending}>
              {labels.clockInNow}
            </Button>
          </div>
        ) : (
          <form
            className="mt-3 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (openCheckIn && !outcome) {
                setError(labels.chooseOutcome);
                return;
              }
              const form = new FormData(event.currentTarget);
              form.set("intent", openCheckIn ? "check-out" : "check-in");
              if (openCheckIn) form.set("outcome", outcome);
              void post(form);
            }}
          >
            {openCheckIn ? (
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">{labels.outcome}</legend>
                {(
                  [
                    ["COMPLETED", labels.outcomeCompleted],
                    ["RETURN_TRIP_NEEDED", labels.outcomeReturnTrip],
                    ["QUOTE_NEEDED", labels.outcomeQuoteNeeded],
                  ] as const
                ).map(([value, label]) => (
                  <label key={value} className="flex items-center gap-2 text-sm">
                    <input type="radio" name="outcome-choice" value={value} checked={outcome === value} onChange={() => setOutcome(value)} />
                    {label}
                  </label>
                ))}
              </fieldset>
            ) : null}
            <div>
              <Label htmlFor="field-note">{openCheckIn ? labels.checkOutNote : labels.checkInNote}</Label>
              <Textarea id="field-note" name="note" />
            </div>
            <div>
              <Label htmlFor="field-photo">{openCheckIn ? labels.afterPhoto : labels.frontPhoto}</Label>
              <Input id="field-photo" name="photo" type="file" accept="image/*" capture="environment" />
            </div>
            <Button disabled={pending}>{pending ? labels.saving : openCheckIn ? labels.checkOut : labels.checkIn}</Button>
          </form>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="font-serif text-2xl">{labels.fieldNotes}</h2>
        <form
          className="mt-3 space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            const body = String(new FormData(event.currentTarget).get("body") ?? "");
            void addFieldNoteAction({ jobId, requestId, body }).then((result) => {
              if (!result.ok) setError(result.error);
              else router.refresh();
            });
          }}
        >
          <Textarea name="body" placeholder={labels.notePlaceholder} required />
          <Button disabled={pending}>{labels.addNote}</Button>
        </form>
        <ul className="mt-3 space-y-2 text-sm">
          {notes.map((note) => (
            <li key={note.id} className="rounded-xl border border-line p-3">
              <TranslatedText
                original={note.body}
                translated={note.translated ?? null}
                viewOriginal={labels.viewOriginal}
                viewTranslation={labels.viewTranslation}
              />
              <p className="mt-1 text-xs text-stone-500">
                {note.userName} · {note.createdAt}
              </p>
            </li>
          ))}
          {notes.length === 0 ? <li className="text-stone-500">{labels.noNotes}</li> : null}
        </ul>
      </section>

      <section className="rounded-2xl border border-line bg-paper p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-2xl">{labels.photos}</h2>
          {photos.length > 0 ? (
            <a
              className="text-sm text-copper"
              href={`/api/field/zip?${jobId ? `jobId=${jobId}` : `requestId=${requestId}`}`}
            >
              {labels.downloadAll}
            </a>
          ) : null}
        </div>
        <form
          className="mt-3 grid gap-2 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            form.set("intent", "photos");
            void post(form);
          }}
        >
          <div className="sm:col-span-2">
            <Label htmlFor="more-photos">{labels.addPhotos}</Label>
            <Input id="more-photos" name="photos" type="file" accept="image/*" multiple />
          </div>
          <div>
            <Label htmlFor="category">{labels.category}</Label>
            <select id="category" name="category" className="mt-1 h-10 w-full rounded-lg border border-line bg-white px-3 text-sm" defaultValue="PROGRESS">
              <option value="CHECK_IN">{photoCategoryText(lang, "CHECK_IN", "Check-in (Front of house)")}</option>
              <option value="PROGRESS">{photoCategoryText(lang, "PROGRESS", "Work / Progress")}</option>
              <option value="CHECK_OUT">{photoCategoryText(lang, "CHECK_OUT", "After / Check-out")}</option>
              <option value="OTHER">{photoCategoryText(lang, "OTHER", "Other")}</option>
            </select>
          </div>
          <div>
            <Label htmlFor="caption">{labels.caption}</Label>
            <Input id="caption" name="caption" />
          </div>
          <div className="sm:col-span-2">
            <Button disabled={pending}>{labels.uploadPhotos}</Button>
          </div>
        </form>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {photos.map((photo) => (
            <li key={photo.id} className="overflow-hidden rounded-xl border border-line">
              <button type="button" className="block w-full" onClick={() => setViewerIndex(photos.findIndex((item) => item.id === photo.id))}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/field/photos/${photo.id}`} alt={photo.caption || photo.categoryLabel} className="h-40 w-full object-cover" />
              </button>
              <div className="space-y-1 p-3 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-copper">{photo.categoryLabel}</p>
                {photo.caption ? <p>{photo.caption}</p> : null}
                <p className="text-xs text-stone-500">
                  {photo.userName} · {photo.createdAt}
                </p>
                <div className="flex gap-3">
                  <a className="text-copper" href={`/api/field/photos/${photo.id}?download=1`}>
                    {labels.download}
                  </a>
                  {canDelete ? (
                    <button
                      type="button"
                      className="text-stone-500"
                      onClick={() =>
                        void deleteFieldPhotoAction(photo.id, jobId, requestId).then((result) => {
                          if (!result.ok) setError(result.error);
                          else router.refresh();
                        })
                      }
                    >
                      {labels.delete}
                    </button>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
        {photos.length === 0 ? <p className="mt-3 text-sm text-stone-500">{labels.noPhotos}</p> : null}
      </section>

      <section className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="font-serif text-2xl">{labels.checkInLog}</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {checkIns.map((entry) => (
            <li key={entry.id} className="rounded-xl border border-line p-3">
              <p className="font-medium">{entry.userName}</p>
              <p>{labels.in} {entry.checkInAt}</p>
              <p>{entry.checkOutAt ? `${labels.checkOut} ${entry.checkOutAt}` : labels.stillCheckedIn}</p>
              {entry.outcomeLabel ? <p className="text-stone-600">{labels.outcome}: {entry.outcomeLabel}</p> : null}
              {entry.checkInNote ? <p className="text-stone-600">{labels.in}: {entry.checkInNote}</p> : null}
              {entry.checkOutNote ? <p className="text-stone-600">{labels.checkOut}: {entry.checkOutNote}</p> : null}
              {canEditCheckIns ? (
                <div className="mt-2 space-y-2">
                  <form
                    className="flex flex-wrap gap-1"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const form = new FormData(event.currentTarget);
                      void fetch(`/api/field/check-ins/${entry.id}`, {
                        method: "PATCH",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({
                          checkInAt: entry.checkInAtIso,
                          checkOutAt: entry.checkOutAtIso || null,
                          checkInNote: String(form.get("checkInNote") ?? ""),
                          checkOutNote: String(form.get("checkOutNote") ?? ""),
                          outcome: String(form.get("outcome") ?? "") || null,
                          reason: String(form.get("reason") ?? ""),
                        }),
                      }).then(async (response) => {
                        const data = (await response.json()) as { error?: string };
                        if (!response.ok) setError(data.error || labels.saveFailed);
                        else router.refresh();
                      });
                    }}
                  >
                    <input name="checkInNote" defaultValue={entry.checkInNote} className="h-8 rounded border border-line px-2 text-xs" aria-label={labels.checkInNote} />
                    <input name="checkOutNote" defaultValue={entry.checkOutNote} className="h-8 rounded border border-line px-2 text-xs" aria-label={labels.checkOutNote} />
                    <select name="outcome" defaultValue={entry.outcome ?? ""} className="h-8 rounded border border-line px-2 text-xs" aria-label={labels.outcome}>
                      <option value="">{labels.outcome}</option>
                      <option value="COMPLETED">{labels.outcomeCompleted}</option>
                      <option value="RETURN_TRIP_NEEDED">{labels.outcomeReturnTrip}</option>
                      <option value="QUOTE_NEEDED">{labels.outcomeQuoteNeeded}</option>
                    </select>
                    <input name="reason" placeholder="Reason" className="h-8 rounded border border-line px-2 text-xs" aria-label="Edit reason" />
                    <button className="text-xs text-copper" type="submit">
                      Save
                    </button>
                  </form>
                  <button
                    type="button"
                    className="text-xs text-stone-500"
                    onClick={() =>
                      void fetch(`/api/field/check-ins/${entry.id}`, {
                        method: "DELETE",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ reason: "Removed from the job" }),
                      }).then(async (response) => {
                        const data = (await response.json()) as { error?: string };
                        if (!response.ok) setError(data.error || labels.saveFailed);
                        else router.refresh();
                      })
                    }
                  >
                    {labels.delete}
                  </button>
                  {entry.audits.length ? (
                    <ul className="space-y-1 text-xs text-stone-500">
                      {entry.audits.map((audit) => (
                        <li key={audit.id}>{audit.label}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
          {checkIns.length === 0 ? <li className="text-stone-500">{labels.noCheckIns}</li> : null}
        </ul>
      </section>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}

      {viewing ? (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-ink/90"
          role="dialog"
          aria-modal="true"
          aria-label={labels.photoViewer}
          onClick={() => setViewerIndex(null)}
        >
          <button
            type="button"
            aria-label={labels.closePhoto}
            className="absolute right-3 top-3 z-10 grid h-11 w-11 place-items-center rounded-full bg-white text-ink shadow"
            onClick={() => setViewerIndex(null)}
          >
            <X className="h-6 w-6" />
          </button>
          {photos.length > 1 ? (
            <>
              <button
                type="button"
                aria-label={labels.previousPhoto}
                className="absolute left-2 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ink"
                onClick={(event) => {
                  event.stopPropagation();
                  setViewerIndex((index) => (index == null ? index : (index - 1 + photos.length) % photos.length));
                }}
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button
                type="button"
                aria-label={labels.nextPhoto}
                className="absolute right-2 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ink"
                onClick={(event) => {
                  event.stopPropagation();
                  setViewerIndex((index) => (index == null ? index : (index + 1) % photos.length));
                }}
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          ) : null}
          <div className="flex min-h-0 flex-1 items-center justify-center px-12 py-16">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/field/photos/${viewing.id}`}
              alt={viewing.caption || viewing.categoryLabel}
              className="max-h-full max-w-full object-contain"
              onClick={(event) => event.stopPropagation()}
            />
          </div>
          <div className="shrink-0 bg-ink px-4 py-3 text-sm text-white" onClick={(event) => event.stopPropagation()}>
            <p className="text-xs font-semibold uppercase tracking-wide text-copper-soft">{viewing.categoryLabel}</p>
            {viewing.caption ? <p className="mt-1">{viewing.caption}</p> : null}
            <p className="mt-1 text-xs text-stone-300">
              {viewing.userName} · {viewing.createdAt}
              {photos.length > 1 && viewerIndex != null ? ` · ${viewerIndex + 1} ${labels.of} ${photos.length}` : ""}
            </p>
            <a className="mt-2 inline-block text-sm text-white underline" href={`/api/field/photos/${viewing.id}?download=1`}>
              {labels.download}
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
