"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function CopyLink({ url, label = "Copy client link" }: { url: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      onClick={async () => {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }}
    >
      {copied ? "Copied" : label}
    </Button>
  );
}
