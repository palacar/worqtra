import { PageHeader } from "@/components/page-header";
import { formatWhen } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { requireMasterViewer } from "@/server/viewer";
import { resolveErrorAction } from "@/server/health-actions";

export const metadata = { title: "System health" };

export default async function SystemHealthPage() {
  await requireMasterViewer("companies");
  const [errors, checks, events] = await Promise.all([
    prisma.errorEvent.findMany({ orderBy: { lastSeen: "desc" }, take: 30 }),
    prisma.uptimeCheck.findMany({ orderBy: { checkedAt: "desc" }, take: 20 }),
    prisma.securityEvent.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Worqtra platform" title="System health" description="Unhandled errors, recent uptime checks, and security events." />
      <section className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="font-serif text-2xl">Errors</h2>
        <ul className="mt-3 space-y-3 text-sm">
          {errors.map((error) => (
            <li key={error.id} className="rounded-xl bg-stone-50 p-3">
              <p className="font-medium">{error.message}</p>
              <p className="text-stone-600">{error.count} seen · {error.route || "unknown route"} · last {formatWhen(error.lastSeen, true)}</p>
              {error.resolvedAt ? <p className="text-stone-500">Resolved</p> : (
                <form action={resolveErrorAction.bind(null, error.id)}>
                  <button className="mt-2 text-copper" type="submit">Mark resolved</button>
                </form>
              )}
            </li>
          ))}
          {errors.length === 0 ? <li className="text-stone-500">No errors recorded.</li> : null}
        </ul>
      </section>
      <section className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="font-serif text-2xl">Uptime</h2>
        <ul className="mt-3 space-y-1 text-sm">
          {checks.map((check) => (
            <li key={check.id}>{check.ok ? "Up" : "Down"} · {check.target} · {formatWhen(check.checkedAt, true)} · {check.detail}</li>
          ))}
          {checks.length === 0 ? <li className="text-stone-500">No uptime checks yet. The reminder cron records them.</li> : null}
        </ul>
      </section>
      <section className="rounded-2xl border border-line bg-paper p-4">
        <h2 className="font-serif text-2xl">Security events</h2>
        <ul className="mt-3 space-y-1 text-sm">
          {events.map((event) => (
            <li key={event.id}>{formatWhen(event.createdAt, true)} · {event.kind} · {event.email || "—"}</li>
          ))}
          {events.length === 0 ? <li className="text-stone-500">No security events yet.</li> : null}
        </ul>
      </section>
    </div>
  );
}
