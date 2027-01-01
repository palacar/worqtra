"use client";

import dynamic from "next/dynamic";
import type { ScheduleMapStop } from "@/server/schedule-map";

const ScheduleMap = dynamic(() => import("@/components/schedule-map").then((mod) => mod.ScheduleMap), {
  ssr: false,
  loading: () => <div className="flex h-[420px] items-center justify-center rounded-2xl border border-line bg-paper text-sm text-stone-500">Loading map…</div>,
});

export function ScheduleMapLoader(props: {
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
  return <ScheduleMap {...props} />;
}
