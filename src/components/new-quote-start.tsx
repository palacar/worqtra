"use client";

import { useMemo, useState } from "react";
import { DocumentEditor } from "@/components/document-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Preset = {
  id: string;
  name: string;
  title: string;
  description: string;
  items: { name: string; description: string; quantity: number; unitPriceCents: number }[];
};

export function NewQuoteStart({
  presets,
  formProps,
  requestPanel = null,
  lang = "en",
}: {
  presets: Preset[];
  formProps: React.ComponentProps<typeof DocumentEditor>;
  requestPanel?: React.ComponentProps<typeof DocumentEditor>["requestPanel"];
  lang?: "en" | "es";
}) {
  const [mode, setMode] = useState<"choose" | "blank" | "preset">("blank");
  const [query, setQuery] = useState("");
  const [preset, setPreset] = useState<Preset | null>(null);
  const matches = useMemo(
    () => presets.filter((item) => `${item.name} ${item.title}`.toLowerCase().includes(query.toLowerCase())).slice(0, 12),
    [presets, query],
  );
  const chooser = presets.length ? (
    <div className="mb-4 space-y-3 rounded-2xl border border-line bg-paper p-4">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant={mode === "preset" ? "default" : "outline"} onClick={() => setMode("preset")}>
          Use a preset service
        </Button>
        <Button type="button" variant={mode === "blank" ? "default" : "outline"} onClick={() => { setMode("blank"); setPreset(null); }}>
          Start blank
        </Button>
      </div>
      {mode === "preset" && !preset ? (
        <div className="space-y-2">
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search preset services" />
          <ul className="space-y-1">
            {matches.map((item) => (
              <li key={item.id}>
                <button type="button" className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-stone-50" onClick={() => setPreset(item)}>
                  {item.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  ) : null;
  const base = formProps.initial;
  const initial = preset && base
    ? {
        ...base,
        title: preset.title,
        descriptionOfWork: preset.description,
        notes: preset.description,
        lines: preset.items.map((item) => ({
          description: item.name,
          details: item.description,
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
          taxable: true,
        })),
      }
    : base;
  return (
    <div>
      {chooser}
      <DocumentEditor key={preset?.id ?? "blank"} {...formProps} initial={initial} presets={presets} requestPanel={requestPanel} lang={lang} />
    </div>
  );
}
