"use client";

import { useState } from "react";

export function DocumentThumbs({
  images,
  portalToken,
}: {
  images: { id: string; caption: string }[];
  portalToken?: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  if (!images.length) return null;
  const src = (id: string) => `/api/documents/images/${id}${portalToken ? `?portal=${portalToken}` : ""}`;
  return (
    <>
      <div className="mt-2 flex flex-wrap gap-2">
        {images.map((image) => (
          <button key={image.id} type="button" className="h-[120px] w-[120px] overflow-hidden rounded-md border border-[#e2e8f0]" onClick={() => setOpen(image.id)}>
            {/* Thumbnails are compressed document photos. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src(image.id)} alt={image.caption || "Document photo"} className="h-full w-full object-cover" />
          </button>
        ))}
      </div>
      {open ? (
        <button type="button" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setOpen(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src(open)} alt="Full size" className="max-h-full max-w-full object-contain" />
        </button>
      ) : null}
    </>
  );
}
