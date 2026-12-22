"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Lang } from "@/lib/i18n";

export function LanguageToggle({ language, tone = "dark" }: { language: Lang; tone?: "dark" | "light" }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const next = language === "es" ? "en" : "es";

  async function choose(value: Lang) {
    if (value === language || pending) return;
    setPending(true);
    const response = await fetch("/api/account/language", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language: value }),
    });
    setPending(false);
    if (response.ok) router.refresh();
  }

  const base = tone === "dark" ? "border-white/20 text-white" : "border-line text-ink";
  const active = tone === "dark" ? "bg-white text-ink" : "bg-ink text-white";

  return (
    <div className={`inline-flex overflow-hidden rounded-lg border ${base}`} role="group" aria-label="Language">
      <button
        type="button"
        className={`px-2.5 py-1 text-xs font-semibold ${language === "en" ? active : ""}`}
        onClick={() => void choose("en")}
        disabled={pending}
      >
        EN
      </button>
      <button
        type="button"
        className={`px-2.5 py-1 text-xs font-semibold ${language === "es" ? active : ""}`}
        onClick={() => void choose("es")}
        disabled={pending}
      >
        ES
      </button>
      <span className="sr-only">{next}</span>
    </div>
  );
}
