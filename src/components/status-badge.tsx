import { statusLabel } from "@/lib/labels";
import { statusText, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const TONE: Record<string, string> = {
  DRAFT: "bg-stone-200/80 text-stone-700",
  SENT: "bg-sky-100 text-sky-900",
  VIEWED: "bg-indigo-100 text-indigo-900",
  AWAITING: "bg-amber-100 text-amber-950",
  APPROVED: "bg-moss-soft text-moss",
  CHANGES_REQUESTED: "bg-amber-100 text-amber-950",
  CONVERTED: "bg-moss-soft text-moss",
  DECLINED: "bg-rose-100 text-rose-900",
  EXPIRED: "bg-amber-100 text-amber-950",
  PAID: "bg-moss-soft text-moss",
  PARTIAL: "bg-amber-100 text-amber-950",
  OVERDUE: "bg-rose-100 text-rose-900",
  VOID: "bg-stone-200 text-stone-500",
  NEW: "bg-sky-100 text-sky-900",
  ASSESSED: "bg-indigo-100 text-indigo-900",
  QUOTED: "bg-copper-soft text-copper",
  CLOSED: "bg-stone-200 text-stone-600",
  LOST: "bg-stone-200 text-stone-500",
  UNSCHEDULED: "bg-stone-200 text-stone-700",
  SCHEDULED: "bg-indigo-100 text-indigo-900",
  IN_PROGRESS: "bg-sky-100 text-sky-900",
  COMPLETED: "bg-moss-soft text-moss",
  RETURN_TRIP_NEEDED: "bg-amber-100 text-amber-950",
  QUOTE_NEEDED: "bg-copper-soft text-copper",
  CANCELED: "bg-stone-200 text-stone-500",
  OPEN: "bg-moss-soft text-moss",
  SUBMITTED: "bg-amber-100 text-amber-950",
  REJECTED: "bg-rose-100 text-rose-900",
  ACTIVE: "bg-moss-soft text-moss",
  ARCHIVED: "bg-stone-200 text-stone-600",
  LATE: "bg-rose-100 text-rose-900",
  SUSPENDED: "bg-stone-300 text-stone-800",
  TRIALING: "bg-amber-100 text-amber-950",
  PAST_DUE: "bg-rose-100 text-rose-900",
  INCOMPLETE: "bg-amber-100 text-amber-950",
};

export function StatusBadge({ status, className, lang = "en" }: { status: string; className?: string; lang?: Lang }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
        TONE[status] ?? "bg-stone-200 text-stone-700",
        className,
      )}
    >
      {statusText(lang, status, statusLabel(status))}
    </span>
  );
}
