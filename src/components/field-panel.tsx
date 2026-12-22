"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { addFieldNoteAction, deleteFieldPhotoAction } from "@/server/field-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type CheckIn = {
  id: string;
  checkInAt: string;
  checkOutAt: string | null;
  checkInNote: string;
  checkOutNote: string;
  userName: string;
};

type Note = { id: string; body: string; createdAt: string; userName: string };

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
  checkIns,
  notes,
  photos,
  canDelete,
}: {
  jobId?: string;
  requestId?: string;
  openCheckIn: boolean;
  checkIns: CheckIn[];
  notes: Note[];
  photos: Photo[];
  canDelete: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const viewing = viewerIndex == null ? null : photos[viewerIndex] ?? null;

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
    const response = await fetch("/api/field/photos", { method: "POST", body: form });
    const data = (await response.json()) as { error?: string };
    setPending(false);
    if (!response.ok) {
      setError(data.error || "That did not save.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-4" id="check-in">
      <section className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="font-serif text-2xl">{openCheckIn ? "Checked in" : "Check in"}</h2>
        <p className="mt-1 text-sm text-stone-600">
          {openCheckIn ? "You are on site. Check out when the visit is done." : "Check in when you arrive. A front-of-house photo is optional."}
        </p>
        <form
          className="mt-3 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            form.set("intent", openCheckIn ? "check-out" : "check-in");
            void post(form);
          }}
        >
          <div>
            <Label htmlFor="field-note">{openCheckIn ? "Check-out note" : "Check-in note"}</Label>
            <Textarea id="field-note" name="note" />
          </div>
          <div>
            <Label htmlFor="field-photo">{openCheckIn ? "After photo" : "Front of house photo"}</Label>
            <Input id="field-photo" name="photo" type="file" accept="image/*" capture="environment" />
          </div>
          <Button disabled={pending}>{pending ? "Saving…" : openCheckIn ? "Check out" : "Check in"}</Button>
        </form>
      </section>

      <section className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="font-serif text-2xl">Field notes</h2>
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
          <Textarea name="body" placeholder="What did you find or finish?" required />
          <Button disabled={pending}>Add note</Button>
        </form>
        <ul className="mt-3 space-y-2 text-sm">
          {notes.map((note) => (
            <li key={note.id} className="rounded-xl border border-line p-3">
              <p>{note.body}</p>
              <p className="mt-1 text-xs text-stone-500">
                {note.userName} · {note.createdAt}
              </p>
            </li>
          ))}
          {notes.length === 0 ? <li className="text-stone-500">No field notes yet.</li> : null}
        </ul>
      </section>

      <section className="rounded-2xl border border-line bg-paper p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-2xl">Photos</h2>
          {photos.length > 0 ? (
            <a
              className="text-sm text-copper"
              href={`/api/field/zip?${jobId ? `jobId=${jobId}` : `requestId=${requestId}`}`}
            >
              Download all photos (.zip)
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
            <Label htmlFor="more-photos">Add photos</Label>
            <Input id="more-photos" name="photos" type="file" accept="image/*" multiple />
          </div>
          <div>
            <Label htmlFor="category">Category</Label>
            <select id="category" name="category" className="mt-1 h-10 w-full rounded-lg border border-line bg-white px-3 text-sm" defaultValue="PROGRESS">
              <option value="CHECK_IN">Check-in (Front of house)</option>
              <option value="PROGRESS">Work / Progress</option>
              <option value="CHECK_OUT">After / Check-out</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
          <div>
            <Label htmlFor="caption">Caption</Label>
            <Input id="caption" name="caption" />
          </div>
          <div className="sm:col-span-2">
            <Button disabled={pending}>Upload photos</Button>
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
                    Download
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
                      Delete
                    </button>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
        {photos.length === 0 ? <p className="mt-3 text-sm text-stone-500">No photos yet.</p> : null}
      </section>

      <section className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="font-serif text-2xl">Check-in log</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {checkIns.map((entry) => (
            <li key={entry.id} className="rounded-xl border border-line p-3">
              <p className="font-medium">{entry.userName}</p>
              <p>In {entry.checkInAt}</p>
              <p>{entry.checkOutAt ? `Out ${entry.checkOutAt}` : "Still checked in"}</p>
              {entry.checkInNote ? <p className="text-stone-600">In: {entry.checkInNote}</p> : null}
              {entry.checkOutNote ? <p className="text-stone-600">Out: {entry.checkOutNote}</p> : null}
            </li>
          ))}
          {checkIns.length === 0 ? <li className="text-stone-500">No check-ins yet.</li> : null}
        </ul>
      </section>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}

      {viewing ? (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-ink/90"
          role="dialog"
          aria-modal="true"
          aria-label="Photo viewer"
          onClick={() => setViewerIndex(null)}
        >
          <button
            type="button"
            aria-label="Close photo"
            className="absolute right-3 top-3 z-10 grid h-11 w-11 place-items-center rounded-full bg-white text-ink shadow"
            onClick={() => setViewerIndex(null)}
          >
            <X className="h-6 w-6" />
          </button>
          {photos.length > 1 ? (
            <>
              <button
                type="button"
                aria-label="Previous photo"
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
                aria-label="Next photo"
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
              {photos.length > 1 && viewerIndex != null ? ` · ${viewerIndex + 1} of ${photos.length}` : ""}
            </p>
            <a className="mt-2 inline-block text-sm text-white underline" href={`/api/field/photos/${viewing.id}?download=1`}>
              Download
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
