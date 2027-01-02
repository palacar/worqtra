"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

function isPhonePdf() {
  if (typeof navigator === "undefined") return false;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios || window.matchMedia("(max-width: 720px)").matches;
}

export function PdfPreviewButton({
  href,
  title,
  label = "View PDF",
  className = "text-sm text-copper",
}: {
  href: string;
  title: string;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {label}
      </button>
      {open ? <PdfPreview href={href} title={title} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

export function PdfPreview({ href, title, onClose }: { href: string; title: string; onClose: () => void }) {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [blobUrl, setBlobUrl] = useState("");
  const [pages, setPages] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const downloadHref = `${href}${href.includes("?") ? "&" : "?"}download=1`;

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    let objectUrl = "";
    setStatus("loading");
    setError("");
    setPages([]);
    setBlobUrl("");
    void (async () => {
      try {
        const response = await fetch(href, { credentials: "same-origin" });
        if (!response.ok) throw new Error(response.status === 404 ? "This PDF is not available." : "The PDF could not be generated.");
        const blob = await response.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        if (isPhonePdf()) {
          const images = await renderPdfPages(blob);
          if (cancelled) return;
          setPages(images);
        } else {
          setBlobUrl(objectUrl);
        }
        setStatus("ready");
      } catch (caught) {
        if (cancelled) return;
        setStatus("error");
        setError(caught instanceof Error ? caught.message : "The PDF could not be generated.");
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [href, attempt]);

  function printPreview() {
    if (pages.length) {
      const popup = window.open("", "_blank");
      if (!popup) return;
      popup.document.write(`<title>${title}</title>${pages.map((src) => `<img src="${src}" style="width:100%;display:block;margin:0 0 12px" />`).join("")}`);
      popup.document.close();
      popup.focus();
      popup.print();
      return;
    }
    frameRef.current?.contentWindow?.focus();
    frameRef.current?.contentWindow?.print();
  }

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-black/70" onClick={onClose} role="presentation">
      <div className="flex flex-wrap items-center gap-2 bg-[#1f1f1f] px-3 py-2 text-white" onClick={(event) => event.stopPropagation()}>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</p>
        <Button type="button" size="sm" variant="secondary" asChild>
          <a href={downloadHref}>Download</a>
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={printPreview} disabled={status !== "ready"}>
          Print
        </Button>
        <Button type="button" size="sm" variant="secondary" asChild>
          <a href={href} target="_blank" rel="noreferrer">Open in new tab</a>
        </Button>
        <button type="button" aria-label="Close" className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-md text-xl leading-none hover:bg-white/10" onClick={onClose}>
          ×
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-3 py-3" onClick={(event) => event.stopPropagation()}>
        {status === "loading" ? (
          <div className="flex h-full items-center justify-center text-sm text-white">
            <span className="mr-2 inline-block h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            Preparing PDF…
          </div>
        ) : null}
        {status === "error" ? (
          <div className="mx-auto mt-16 max-w-sm rounded-xl bg-white p-5 text-center text-sm text-ink">
            <p>{error}</p>
            <Button type="button" className="mt-4" onClick={() => setAttempt((value) => value + 1)}>Retry</Button>
          </div>
        ) : null}
        {status === "ready" && blobUrl ? (
          <iframe ref={frameRef} title={title} src={blobUrl} className="mx-auto block h-full min-h-[70vh] w-full max-w-4xl bg-white" />
        ) : null}
        {status === "ready" && pages.length ? (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
            {pages.map((src, index) => (
              // Page images are rendered locally from the generated PDF.
              // eslint-disable-next-line @next/next/no-img-element
              <img key={src} src={src} alt={`${title} page ${index + 1}`} className="w-full bg-white shadow" />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

async function renderPdfPages(blob: Blob) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const data = new Uint8Array(await blob.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data }).promise;
  const images: string[] = [];
  const width = Math.min(window.innerWidth - 24, 900);
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: width / base.width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This phone could not draw the PDF.");
    await page.render({ canvasContext: context, viewport, canvas }).promise;
    images.push(canvas.toDataURL("image/jpeg", 0.82));
    canvas.width = 0;
    canvas.height = 0;
  }
  await pdf.cleanup();
  return images;
}
