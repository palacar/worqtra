"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { directionsHref } from "@/lib/schedule-map";
import type { ScheduleMapStop } from "@/server/schedule-map";

function pinColor(stop: ScheduleMapStop, colorByTech: boolean) {
  if (stop.completed) return "#7d8b84";
  if (colorByTech) return stop.technicianColor || "#0f172a";
  return stop.technicianNames.length ? "#0f172a" : "#9a3412";
}

function timeWindow(stop: ScheduleMapStop) {
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    hour: "numeric",
    minute: "2-digit",
  });
  return `${format.format(new Date(stop.startsAt))} – ${format.format(new Date(stop.endsAt))}`;
}

export function ScheduleMap({
  stops,
  unmapped,
  labels,
}: {
  stops: ScheduleMapStop[];
  unmapped: ScheduleMapStop[];
  labels: {
    directions: string;
    openJob: string;
    couldntMap: string;
    empty: string;
    unassigned: string;
    time: string;
    address: string;
    assigned: string;
    status: string;
    completed: string;
    scheduled: string;
  };
}) {
  const mapNode = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(stops[0]?.id ?? null);
  const selected = stops.find((stop) => stop.id === selectedId) ?? null;
  const colorByTech = useMemo(() => new Set(stops.map((stop) => stop.technicianNames[0] || "")).size > 1, [stops]);
  const apple = typeof navigator !== "undefined" && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);

  useEffect(() => {
    if (!mapNode.current || mapRef.current) return;
    const map = L.map(mapNode.current, { scrollWheelZoom: false });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layer = L.layerGroup().addTo(map);
    const bounds: L.LatLngExpression[] = [];
    for (const stop of stops) {
      if (stop.lat == null || stop.lng == null) continue;
      const color = pinColor(stop, colorByTech);
      const marker = L.marker([stop.lat, stop.lng], {
        icon: L.divIcon({
          className: "",
          html: `<span style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:999px;background:${color};color:white;font:600 12px/1 sans-serif;border:2px solid white;box-shadow:0 1px 4px rgba(15,23,42,.35);opacity:${stop.completed ? 0.72 : 1}">${stop.number}</span>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        }),
      });
      marker.on("click", () => setSelectedId(stop.id));
      marker.addTo(layer);
      bounds.push([stop.lat, stop.lng]);
    }
    if (bounds.length === 1) map.setView(bounds[0], 14);
    else if (bounds.length > 1) map.fitBounds(L.latLngBounds(bounds), { padding: [28, 28] });
    else map.setView([30.2672, -97.7431], 11);
    const timer = window.setTimeout(() => map.invalidateSize(), 50);
    return () => {
      window.clearTimeout(timer);
      layer.remove();
    };
  }, [stops, colorByTech]);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.8fr)]">
      <div className="space-y-3">
        <div ref={mapNode} className="h-[420px] w-full overflow-hidden rounded-2xl border border-line lg:h-[640px]" />
        {selected ? (
          <article className="rounded-2xl border border-line bg-paper p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">#{selected.number}</p>
            <h2 className="mt-1 font-serif text-2xl">{selected.title}</h2>
            <p className="mt-1 text-sm text-stone-600">{selected.clientName}</p>
            <dl className="mt-3 space-y-1 text-sm">
              <div><dt className="inline text-stone-500">{labels.time} </dt><dd className="inline">{timeWindow(selected)}</dd></div>
              <div><dt className="inline text-stone-500">{labels.address} </dt><dd className="inline">{selected.address || "No address"}</dd></div>
              <div><dt className="inline text-stone-500">{labels.assigned} </dt><dd className="inline">{selected.technicianNames.join(", ") || labels.unassigned}</dd></div>
              <div><dt className="inline text-stone-500">{labels.status} </dt><dd className="inline">{selected.completed ? labels.completed : selected.status === "SCHEDULED" ? labels.scheduled : selected.status}</dd></div>
            </dl>
            <div className="mt-3 flex flex-wrap gap-3 text-sm">
              <Link className="text-copper" href={selected.href}>{labels.openJob}</Link>
              {selected.address ? (
                <a className="text-copper" href={directionsHref(selected.address, apple)} target="_blank" rel="noreferrer">
                  {labels.directions}
                </a>
              ) : null}
            </div>
          </article>
        ) : (
          <p className="text-sm text-stone-500">{labels.empty}</p>
        )}
      </div>
      <div className="space-y-4">
        <ol className="space-y-2">
          {stops.map((stop) => (
            <li key={stop.id}>
              <button
                type="button"
                onClick={() => setSelectedId(stop.id)}
                className={`flex w-full items-start gap-3 rounded-xl border px-3 py-2 text-left text-sm ${selectedId === stop.id ? "border-copper bg-copper-soft" : "border-line bg-paper"}`}
              >
                <span
                  className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                  style={{ background: pinColor(stop, colorByTech), opacity: stop.completed ? 0.72 : 1 }}
                >
                  {stop.number}
                </span>
                <span>
                  <span className="block font-medium">{stop.title}</span>
                  <span className="block text-stone-500">{timeWindow(stop)} · {stop.technicianNames.join(", ") || labels.unassigned}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
        {unmapped.length ? (
          <section className="rounded-2xl border border-line bg-paper p-4">
            <h2 className="font-serif text-xl">{labels.couldntMap}</h2>
            <ul className="mt-2 space-y-2 text-sm">
              {unmapped.map((stop) => (
                <li key={stop.id}>
                  <button type="button" className="text-left text-copper" onClick={() => setSelectedId(stop.id)}>
                    #{stop.number} {stop.title}
                  </button>
                  <p className="text-stone-500">{stop.address || "No address"}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}
