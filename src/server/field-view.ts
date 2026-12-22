import { formatWhen } from "@/lib/dates";
import { hoursBetween } from "@/lib/format";
import type { Viewer } from "@/lib/guards";
import { langOf, localeOf, messages, photoCategoryText } from "@/lib/i18n";
import { translatedOrNull } from "@/lib/translate";
import { listFieldWork, PHOTO_CATEGORIES, type FieldTarget } from "@/server/field";

export async function fieldPanelProps(viewer: Viewer, target: FieldTarget) {
  const lang = langOf(viewer);
  const locale = localeOf(lang);
  const copy = messages(lang);
  const work = await listFieldWork(viewer, target);
  const open = work.checkIns.some((entry) => entry.userId === viewer.userId && !entry.checkOutAt);
  const notes = await Promise.all(
    work.notes.map(async (note) => ({
      id: note.id,
      body: note.body,
      translated: await translatedOrNull(note.body, lang),
      userName: note.user.name,
      createdAt: formatWhen(note.createdAt, true, locale),
    })),
  );
  return {
    openCheckIn: open,
    canDelete: work.canDelete,
    lang,
    copy,
    checkIns: work.checkIns.map((entry) => {
      const duration = entry.checkOutAt ? `${hoursBetween(entry.checkInAt, entry.checkOutAt).toFixed(2)} ${copy.hrs}` : "";
      return {
        id: entry.id,
        userName: entry.user.name,
        checkInAt: `${formatWhen(entry.checkInAt, true, locale)}${duration ? ` · ${duration}` : ""}`,
        checkOutAt: entry.checkOutAt ? formatWhen(entry.checkOutAt, true, locale) : null,
        checkInNote: entry.checkInNote,
        checkOutNote: entry.checkOutNote,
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
