"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  createScheduledJobAction,
  createScheduledRequestAction,
  createVisitAction,
  removeFromCalendarAction,
  scheduleExistingRequestAction,
} from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatTimeFromMinutes, formatWeekday } from "@/lib/dates";

const START = 7 * 60;
const END = 18 * 60;

export type CalendarItem = {
  id: string;
  kind: "job" | "request";
  title: string;
  clientName: string;
  href: string;
  technicianName: string;
  color: string;
  startMin: number;
  endMin: number;
  col: number;
  cols: number;
};

type Option = { id: string; label: string; clientId?: string };
type ClientOption = { id: string; name: string; properties: { id: string; label: string }[] };

type Menu =
  | { type: "day"; date: string; x: number; y: number }
  | { type: "item"; item: CalendarItem; x: number; y: number }
  | null;

type DialogKind = "new-request" | "new-job" | "existing-job" | "existing-request" | null;

export function ScheduleBoard({
  days,
  today,
  columns,
  canManage,
  clients,
  jobs,
  requests,
  people,
  createsBlocked = false,
  locale = "en-US",
  labels,
}: {
  days: string[];
  today: string;
  columns: { day: string; items: CalendarItem[] }[];
  canManage: boolean;
  clients: ClientOption[];
  jobs: Option[];
  requests: Option[];
  people: { id: string; name: string }[];
  createsBlocked?: boolean;
  locale?: string;
  labels?: { openDay: string; request: string; job: string };
}) {
  const copy = labels ?? { openDay: "Open day.", request: "Request", job: "Job" };
  const router = useRouter();
  const [menu, setMenu] = useState<Menu>(null);
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [date, setDate] = useState(days[0] ?? today);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!menu) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenu(null);
    }
    function onPointer(event: MouseEvent) {
      const target = event.target;
      if (target instanceof Element && target.closest("[data-schedule-menu]")) return;
      setMenu(null);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointer);
    };
  }, [menu]);

  function openDay(nextDate: string, event: React.MouseEvent) {
    if (!canManage) return;
    event.preventDefault();
    event.stopPropagation();
    setMenu({ type: "day", date: nextDate, x: event.clientX, y: event.clientY });
  }

  function openItem(item: CalendarItem, event: React.MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    setMenu({ type: "item", item, x: event.clientX, y: event.clientY });
  }

  async function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setPending(true);
    setError(null);
    const result = await action();
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDialog(null);
    router.refresh();
  }

  return (
    <div onClick={() => setMenu(null)}>
      <div className="hidden lg:block">
        <div className="grid gap-2" style={{ gridTemplateColumns: `64px repeat(${days.length}, minmax(0, 1fr))` }}>
          <div />
          {days.map((day) => (
            <button
              key={day}
              type="button"
              onClick={(event) => openDay(day, event)}
              className={`rounded-t-lg border border-b-0 border-[#e5e7eb] px-2 py-2 text-left text-sm ${day === today ? "border-copper bg-copper text-white" : "bg-[#f8fafc] text-[#0f172a]"}`}
            >
              {formatWeekday(day, locale)}
            </button>
          ))}
          <div className="relative h-[640px]">
            {Array.from({ length: 11 }, (_, index) => (
              <div key={index} className="absolute left-0 right-0 text-[11px] text-stone-400" style={{ top: `${(index / 11) * 100}%` }}>
                {formatTimeFromMinutes(START + index * 60, locale)}
              </div>
            ))}
          </div>
          {columns.map((column) => (
            <div
              key={column.day}
              className="relative h-[640px] rounded-b-xl border border-[#e5e7eb] bg-white"
              onClick={(event) => openDay(column.day, event)}
            >
              {Array.from({ length: 11 }, (_, index) => (
                <div
                  key={index}
                  className="pointer-events-none absolute left-0 right-0 border-t border-[#e5e7eb]"
                  style={{ top: `${(index / 11) * 100}%` }}
                />
              ))}
              {column.items
                .filter((item) => item.endMin > START && item.startMin < END)
                .map((item) => {
                  const top = Math.max(0, item.startMin - START);
                  const bottom = Math.min(END, item.endMin) - START;
                  const span = END - START;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={(event) => openItem(item, event)}
                      onContextMenu={(event) => openItem(item, event)}
                      className="absolute overflow-hidden rounded-md px-2 py-1 text-left text-xs text-white"
                      style={{
                        top: `${(top / span) * 100}%`,
                        height: `${Math.max(8, ((bottom - top) / span) * 100)}%`,
                        left: `${(item.col / item.cols) * 100}%`,
                        width: `${100 / item.cols}%`,
                        background: item.color,
                      }}
                    >
                      <span className="block text-[10px] uppercase tracking-wide opacity-90">{item.kind === "request" ? copy.request : copy.job}</span>
                      <span className="block font-medium">{item.title}</span>
                      <span className="block opacity-90">
                        {formatTimeFromMinutes(item.startMin, locale)} · {item.clientName}
                      </span>
                    </button>
                  );
                })}
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-4 lg:hidden">
        {columns.map((column) => (
          <section key={column.day} className="rounded-xl border border-[#e2e8f0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <button type="button" className="font-serif text-xl" onClick={(event) => openDay(column.day, event)}>
              {formatWeekday(column.day, locale)}
            </button>
            {canManage ? <p className="text-xs text-stone-500">Tap the date to add work.</p> : null}
            {column.items.length === 0 ? <p className="mt-2 text-sm text-stone-500">{copy.openDay}</p> : null}
            <ul className="mt-2 space-y-2">
              {column.items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="w-full rounded-lg border border-[#e2e8f0] bg-white p-3 text-left text-sm hover:bg-[#f8fafc]"
                    onClick={(event) => openItem(item, event)}
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-copper">{item.kind === "request" ? copy.request : copy.job}</span>
                    <span className="mt-1 block font-medium">{item.title}</span>
                    <span className="block text-stone-600">
                      {formatTimeFromMinutes(item.startMin, locale)} – {formatTimeFromMinutes(item.endMin, locale)} · {item.technicianName}
                    </span>
                    <span className="block text-stone-500">{item.clientName}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {menu ? (
        <div
          data-schedule-menu
          className="fixed z-50 w-60 overflow-hidden rounded-xl border border-[#e2e8f0] bg-white shadow-[0_10px_25px_-5px_rgba(15,23,42,0.12),0_4px_10px_-4px_rgba(15,23,42,0.06)]"
          style={{
            left: Math.max(8, Math.min(menu.x, window.innerWidth - 248)),
            top: Math.max(8, Math.min(menu.y, window.innerHeight - 248)),
          }}
          onClick={(event) => event.stopPropagation()}
        >
          {menu.type === "day" ? (
            <>
              <p className="border-b border-[#e2e8f0] px-3 py-2 text-xs font-medium text-[#64748b]">Add to {formatWeekday(menu.date)}</p>
              <div className="p-1">
                {(
                  [
                    ["new-request", "New request"],
                    ["new-job", "New job"],
                    ["existing-job", "Add existing job"],
                    ["existing-request", "Add existing request"],
                  ] as const
                )
                  .filter(([kind]) => !createsBlocked || (kind !== "new-request" && kind !== "new-job"))
                  .map(([kind, label]) => (
                  <button
                    key={kind}
                    type="button"
                    className="block w-full rounded-lg px-3 py-2 text-left text-sm text-[#0f172a] hover:bg-[#f8fafc]"
                    onClick={() => {
                      setDate(menu.date);
                      setDialog(kind);
                      setMenu(null);
                      setError(null);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="p-1">
              <Link href={menu.item.href} className="block rounded-lg px-3 py-2 text-sm text-[#0f172a] hover:bg-[#f8fafc]">
                Open {menu.item.kind}
              </Link>
              <Link href={`${menu.item.href}#check-in`} className="block rounded-lg px-3 py-2 text-sm text-[#0f172a] hover:bg-[#f8fafc]">
                Check in
              </Link>
              {canManage ? (
                <button
                  type="button"
                  className="mt-1 block w-full rounded-lg border-t border-[#e2e8f0] px-3 py-2 text-left text-sm text-[#0f172a] hover:bg-[#f8fafc]"
                  disabled={pending}
                  onClick={() =>
                    void run(async () => {
                      const result = await removeFromCalendarAction(menu.item.id);
                      setMenu(null);
                      return result;
                    })
                  }
                >
                  Remove from calendar
                  <span className="block text-xs text-[#64748b]">Keeps the {menu.item.kind}</span>
                </button>
              ) : null}
            </div>
          )}
        </div>
      ) : null}

      <Dialog open={dialog != null} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialog === "new-request"
                ? "New request"
                : dialog === "new-job"
                  ? "New job"
                  : dialog === "existing-job"
                    ? "Add existing job"
                    : "Add existing request"}
            </DialogTitle>
            <DialogDescription>This goes on the calendar for {formatWeekday(date)}. The job or request stays even if you remove it later.</DialogDescription>
          </DialogHeader>
          {dialog === "new-request" || dialog === "new-job" ? (
            <CreateForm
              kind={dialog}
              date={date}
              clients={clients}
              people={people}
              pending={pending}
              error={error}
              onSubmit={(values) =>
                void run(() =>
                  dialog === "new-request"
                    ? createScheduledRequestAction(values)
                    : createScheduledJobAction({
                        clientId: values.clientId,
                        propertyId: values.propertyId,
                        title: values.title,
                        technicianId: values.technicianId,
                        date: values.date,
                        start: values.start,
                        end: values.end,
                      }),
                )
              }
            />
          ) : null}
          {dialog === "existing-job" || dialog === "existing-request" ? (
            <PickForm
              kind={dialog}
              date={date}
              options={dialog === "existing-job" ? jobs : requests}
              people={people}
              pending={pending}
              error={error}
              onSubmit={(values) =>
                void run(() =>
                  dialog === "existing-job"
                    ? createVisitAction({
                        jobId: values.id,
                        technicianId: values.technicianId,
                        date: values.date,
                        start: values.start,
                        end: values.end,
                      })
                    : scheduleExistingRequestAction({
                        requestId: values.id,
                        technicianId: values.technicianId,
                        date: values.date,
                        start: values.start,
                        end: values.end,
                      }),
                )
              }
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CreateForm({
  kind,
  date,
  clients,
  people,
  pending,
  error,
  onSubmit,
}: {
  kind: "new-request" | "new-job";
  date: string;
  clients: ClientOption[];
  people: { id: string; name: string }[];
  pending: boolean;
  error: string | null;
  onSubmit: (values: {
    clientId: string;
    propertyId: string | null;
    title: string;
    description: string;
    technicianId: string | null;
    date: string;
    start: string;
    end: string;
  }) => void;
}) {
  const [clientId, setClientId] = useState(clients[0]?.id ?? "");
  const properties = useMemo(() => clients.find((client) => client.id === clientId)?.properties ?? [], [clientId, clients]);
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        onSubmit({
          clientId: String(data.get("clientId") ?? ""),
          propertyId: String(data.get("propertyId") ?? "") || null,
          title: String(data.get("title") ?? ""),
          description: String(data.get("description") ?? ""),
          technicianId: String(data.get("technicianId") ?? "") || null,
          date: String(data.get("date") ?? date),
          start: String(data.get("start") ?? ""),
          end: String(data.get("end") ?? ""),
        });
      }}
    >
      <div>
        <Label htmlFor="clientId">Client</Label>
        <select id="clientId" name="clientId" className="mt-1 h-10 w-full rounded-lg border border-line bg-white px-3 text-sm" value={clientId} onChange={(event) => setClientId(event.target.value)} required>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="propertyId">Property</Label>
        <select id="propertyId" name="propertyId" className="mt-1 h-10 w-full rounded-lg border border-line bg-white px-3 text-sm" defaultValue="">
          <option value="">No property</option>
          {properties.map((property) => (
            <option key={property.id} value={property.id}>
              {property.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="title">Title</Label>
        <Input id="title" name="title" required />
      </div>
      {kind === "new-request" ? (
        <div>
          <Label htmlFor="description">Description</Label>
          <Textarea id="description" name="description" />
        </div>
      ) : null}
      <TimeFields date={date} people={people} />
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <Button disabled={pending || clients.length === 0}>{pending ? "Saving…" : "Add to calendar"}</Button>
    </form>
  );
}

function PickForm({
  date,
  options,
  people,
  pending,
  error,
  onSubmit,
}: {
  kind: "existing-job" | "existing-request";
  date: string;
  options: Option[];
  people: { id: string; name: string }[];
  pending: boolean;
  error: string | null;
  onSubmit: (values: { id: string; technicianId: string | null; date: string; start: string; end: string }) => void;
}) {
  const [filter, setFilter] = useState("");
  const visible = options.filter((option) => option.label.toLowerCase().includes(filter.trim().toLowerCase()));
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        onSubmit({
          id: String(data.get("recordId") ?? ""),
          technicianId: String(data.get("technicianId") ?? "") || null,
          date: String(data.get("date") ?? date),
          start: String(data.get("start") ?? ""),
          end: String(data.get("end") ?? ""),
        });
      }}
    >
      <div>
        <Label htmlFor="filter">Find</Label>
        <Input id="filter" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Search by name or number" />
      </div>
      <div>
        <Label htmlFor="recordId">Choose one</Label>
        <select id="recordId" name="recordId" className="mt-1 h-10 w-full rounded-lg border border-line bg-white px-3 text-sm" required defaultValue={visible[0]?.id}>
          {visible.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <TimeFields date={date} people={people} />
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <Button disabled={pending || visible.length === 0}>{pending ? "Saving…" : "Add to calendar"}</Button>
    </form>
  );
}

function TimeFields({ date, people }: { date: string; people: { id: string; name: string }[] }) {
  return (
    <>
      <div>
        <Label htmlFor="technicianId">Technician</Label>
        <select id="technicianId" name="technicianId" className="mt-1 h-10 w-full rounded-lg border border-line bg-white px-3 text-sm" defaultValue="">
          <option value="">Unassigned</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <Label htmlFor="date">Date</Label>
          <Input id="date" name="date" type="date" defaultValue={date} required />
        </div>
        <div>
          <Label htmlFor="start">Start</Label>
          <Input id="start" name="start" type="time" defaultValue="09:00" required />
        </div>
        <div>
          <Label htmlFor="end">End</Label>
          <Input id="end" name="end" type="time" defaultValue="11:00" required />
        </div>
      </div>
    </>
  );
}
