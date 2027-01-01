"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function FormShare({ publicUrl, formId }: { publicUrl: string; formId: string }) {
  const [copied, setCopied] = useState("");
  const iframe = `<iframe src="${publicUrl}" width="100%" height="720" style="border:0" title="Request form"></iframe>`;
  const script = `<script src="${publicUrl}/embed.js" async></script>`;
  async function copy(label: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopied(label);
  }
  return (
    <div className="space-y-3 rounded-2xl border border-line bg-paper p-4">
      <h2 className="font-serif text-xl">Share</h2>
      <p className="break-all text-sm">{publicUrl}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => void copy("link", publicUrl)}>
          Copy link
        </Button>
        <Button type="button" variant="outline" onClick={() => void copy("iframe", iframe)}>
          Copy embed code
        </Button>
        <Button type="button" variant="outline" onClick={() => void copy("script", script)}>
          Copy JS embed
        </Button>
      </div>
      {copied ? <p className="text-sm text-stone-600">Copied {copied}.</p> : null}
      {/* QR is a public image for this form URL. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/p/forms/${formId}/qr`} alt="QR code for the public form" className="h-36 w-36 rounded-lg border border-line bg-white p-2" />
      <pre className="overflow-x-auto rounded-lg bg-stone-50 p-3 text-xs">{iframe}</pre>
      <pre className="overflow-x-auto rounded-lg bg-stone-50 p-3 text-xs">{script}</pre>
    </div>
  );
}
