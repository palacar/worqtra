"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function RunButton({
  label,
  variant = "outline",
  confirm,
  run,
  hrefPrefix,
  hrefSuffix = "",
}: {
  label: string;
  variant?: "default" | "outline" | "secondary" | "destructive" | "ghost";
  confirm?: string;
  run: () => Promise<{ ok: true; id?: string } | { ok: false; error: string }>;
  hrefPrefix?: string;
  hrefSuffix?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div>
      <Button
        type="button"
        variant={variant}
        disabled={pending}
        onClick={() =>
          start(async () => {
            if (confirm && !window.confirm(confirm)) return;
            const result = await run();
            if (!result.ok) {
              setError(result.error);
              return;
            }
            setError(null);
            if (result.id && hrefPrefix) router.push(`${hrefPrefix}${result.id}${hrefSuffix}`);
            else router.refresh();
          })
        }
      >
        {pending ? "Working…" : label}
      </Button>
      {error ? <p className="mt-1 max-w-xs text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
