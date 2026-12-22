"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { StatusBadge } from "@/components/status-badge";
import { money } from "@/lib/format";
import type { PipelineCard, PipelineColumnId } from "@/lib/pipeline";
import { PIPELINE_COLUMNS } from "@/lib/pipeline";
import { moveCardAction } from "@/server/actions";

export function PipelineBoard({ cards }: { cards: PipelineCard[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState<PipelineColumnId | null>(null);
  const [pending, start] = useTransition();

  function onDrop(column: PipelineColumnId, event: React.DragEvent) {
    event.preventDefault();
    setOver(null);
    const raw = event.dataTransfer.getData("application/json");
    if (!raw) return;
    const payload = JSON.parse(raw) as { kind: PipelineCard["kind"]; id: string };
    start(async () => {
      const result = await moveCardAction({ ...payload, column });
      if (!result.ok) setError(result.error);
      else {
        setError(null);
        router.refresh();
      }
    });
  }

  return (
    <div>
      {error ? <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}
      {pending ? <p className="mb-3 text-sm text-stone-500">Updating the board…</p> : null}
      <div className="flex gap-3 overflow-x-auto pb-4">
        {PIPELINE_COLUMNS.map((column) => {
          const items = cards.filter((card) => card.column === column.id);
          return (
            <section
              key={column.id}
              className={`w-72 shrink-0 rounded-xl border bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${over === column.id ? "border-copper bg-copper-soft" : "border-line"}`}
              onDragOver={(event) => {
                event.preventDefault();
                setOver(column.id);
              }}
              onDragLeave={() => setOver((current) => (current === column.id ? null : current))}
              onDrop={(event) => onDrop(column.id, event)}
            >
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-serif text-lg">{column.label}</h2>
                  <p className="text-xs text-stone-500">{column.hint}</p>
                </div>
                <span className="text-xs text-stone-400">{items.length}</span>
              </div>
              <div className="space-y-2">
                {items.length === 0 ? <p className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-stone-400">Nothing here</p> : null}
                {items.map((card) => (
                  <article
                    key={card.key}
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData("application/json", JSON.stringify({ kind: card.kind, id: card.id }));
                      event.dataTransfer.effectAllowed = "move";
                    }}
                    className="cursor-grab rounded-xl border border-line bg-paper p-3 shadow-sm active:cursor-grabbing"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Link href={card.href} className="font-medium leading-snug hover:text-copper">
                        {card.title}
                      </Link>
                      <StatusBadge status={card.status} />
                    </div>
                    <p className="mt-1 text-sm text-stone-600">{card.clientName}</p>
                    <div className="mt-2 flex items-center justify-between text-xs text-stone-500">
                      <span>{card.meta}</span>
                      {card.amountCents != null ? <span className="font-medium text-ink">{money(card.amountCents)}</span> : null}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
