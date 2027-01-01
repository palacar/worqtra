import { formatWhen } from "@/lib/dates";
import { hoursBetween } from "@/lib/format";
import type { Viewer } from "@/lib/guards";
import { fieldOutcomeLabel } from "@/lib/field-outcomes";
import { langOf, localeOf, messages, photoCategoryText } from "@/lib/i18n";
import { translatedOrNull } from "@/lib/translate";
import { prisma } from "@/lib/db";
import { listFieldWork, PHOTO_CATEGORIES, type FieldTarget } from "@/server/field";
import { openTimeEntry } from "@/server/time";

export async function fieldPanelProps(viewer: Viewer, target: FieldTarget) {
  const lang = langOf(viewer);
  const locale = localeOf(lang);
  const copy = messages(lang);
  const work = await listFieldWork(viewer, target);
  const company = viewer.companyId
    ? await prisma.company.findUnique({
        where: { id: viewer.companyId },
        select: { requireClockLocation: true, requireClockInBeforeJobCheckIn: true },
      })
    : null;
  const openEntry = work.checkIns.find((entry) => entry.userId === viewer.userId && !entry.checkOutAt) ?? null;
  const anyoneOpen = work.checkIns.find((entry) => !entry.checkOutAt) ?? null;
  const openShift = viewer.role === "TECHNICIAN" ? await openTimeEntry(viewer) : { id: "office" };
  const notes = await Promise.all(
    work.notes.map(async (note) => ({
      id: note.id,
      body: note.body,
      translated: await translatedOrNull(note.body, lang),
      userName: note.user.name,
      createdAt: formatWhen(note.createdAt, true, locale),
    })),
  );
  const closedHours = work.checkIns.reduce(
    (sum, entry) => sum + (entry.checkOutAt ? hoursBetween(entry.checkInAt, entry.checkOutAt) : 0),
    0,
  );
  return {
    openCheckIn: Boolean(openEntry),
    openCheckInAt: (openEntry ?? anyoneOpen)?.checkInAt.toISOString() ?? null,
    jobTimeHours: closedHours,
    clockedIn: Boolean(openShift),
    requireLocation: company?.requireClockLocation !== false,
    requireClockInBeforeJobCheckIn: Boolean(company?.requireClockInBeforeJobCheckIn),
    canDelete: work.canDelete,
    canEditCheckIns: work.canEditCheckIns,
    lang,
    copy,
    checkIns: work.checkIns.map((entry) => {
      const duration = entry.checkOutAt ? `${hoursBetween(entry.checkInAt, entry.checkOutAt).toFixed(2)} ${copy.hrs}` : "";
      return {
        id: entry.id,
        userName: entry.user.name,
        checkInAt: `${formatWhen(entry.checkInAt, true, locale)}${duration ? ` · ${duration}` : ""}`,
        checkOutAt: entry.checkOutAt ? formatWhen(entry.checkOutAt, true, locale) : null,
        checkInAtIso: entry.checkInAt.toISOString(),
        checkOutAtIso: entry.checkOutAt?.toISOString() ?? "",
        checkInNote: entry.checkInNote,
        checkOutNote: entry.checkOutNote,
        outcome: entry.outcome,
        outcomeLabel: fieldOutcomeLabel(entry.outcome, lang),
        audits: work.canEditCheckIns
          ? entry.audits.map((audit) => ({
              id: audit.id,
              label: `${audit.actor.name} · ${audit.action.toLowerCase()} · ${formatWhen(audit.createdAt, true, locale)}${audit.reason ? ` · ${audit.reason}` : ""}`,
            }))
          : [],
      };
    }),
    notes,
    photos: work.photos.map((photo) => {
      const english = PHOTO_CATEGORIES.find((item) => item.value === photo.category)?.label ?? "Other";
      return {
        id: photo.id,
        category: photo.category,
        categoryLabel: photoCategoryText(lang, photo.category, english),
        caption: photo.caption,
        userName: photo.uploadedBy.name,
        createdAt: formatWhen(photo.createdAt, true, locale),
      };
    }),
  };
}
