"use client";

import { useState } from "react";
import type { RequestPanelData } from "@/server/request-panel";

export function RequestPanel({
  request,
  documentId,
  documentType,
  placement,
}: {
  request: RequestPanelData;
  documentId?: string | null;
  documentType?: "ESTIMATE" | "JOB";
  placement: "desktop" | "phone";
}) {
  const [open, setOpen] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  async function pickPhoto(storageKey: string, caption: string) {
    if (!documentId || !documentType) {
      setMessage("Save the quote to add this photo.");
      return;
    }
    const data = new FormData();
    data.set("documentType", documentType);
    data.set("documentId", documentId);
    data.set("storageKey", storageKey);
    data.set("caption", caption);
    const response = await fetch("/api/documents/images", { method: "POST", body: data });
    setMessage(response.ok ? "Photo added to this document." : "That photo could not be added.");
  }

  return (
    <section className={`rounded-2xl border border-line bg-paper ${placement === "phone" ? "lg:hidden" : "hidden lg:block"}`}>
      <button
        type="button"
        className="flex w-full items-center justify-between px-4 py-3 text-left"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        <span className="font-serif text-xl">{placement === "phone" ? "Request details" : "Request"}</span>
        <span className="text-sm text-stone-500">{open ? "Hide" : "Show"}</span>
      </button>
      {open ? (
        <div className="space-y-3 border-t border-line px-4 py-3 text-sm">
          <a className="inline-flex text-copper" href={`/requests/${request.id}`} target="_blank" rel="noreferrer">
            View full request
          </a>
          <div>
            <p className="font-semibold">{request.title}</p>
            <p className="text-stone-600">Requested {request.requestedAt}</p>
            <p className="text-stone-600">Request #{request.number}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-stone-500">Service details</p>
            {request.description ? <p className="mt-1 whitespace-pre-wrap">{request.description}</p> : <p className="mt-1 text-stone-500">No service details.</p>}
            {request.answers.map((answer) => (
              <p key={answer.label} className="mt-1">
                <span className="text-stone-500">{answer.label}: </span>
                {answer.value}
              </p>
            ))}
            {request.workOrderNumber ? <p className="mt-1">Work order #{request.workOrderNumber}</p> : null}
            {request.priority ? <p className="mt-1">Priority: {request.priority}</p> : null}
            {request.accessNotes ? <p className="mt-1">Access notes: {request.accessNotes}</p> : null}
          </div>
          {request.photos.length ? (
            <div>
              <p className="text-xs uppercase tracking-wide text-stone-500">Request photos</p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {request.photos.map((photo) => (
                  <button
                    key={photo.id}
                    type="button"
                    className="overflow-hidden rounded-lg border border-line"
                    onClick={() => void pickPhoto(photo.storageKey, photo.caption)}
                    title="Add this photo"
                  >
                    <img src={`/api/field/photos/${photo.id}`} alt={photo.caption} className="h-20 w-full object-cover" />
                  </button>
                ))}
              </div>
              {message ? <p className="mt-2 text-stone-600">{message}</p> : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
