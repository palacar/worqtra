import { formatWhen } from "@/lib/dates";
import { hoursBetween } from "@/lib/format";
import type { Viewer } from "@/lib/guards";
import { listFieldWork, PHOTO_CATEGORIES, type FieldTarget } from "@/server/field";

export async function fieldPanelProps(viewer: Viewer, target: FieldTarget) {
  const work = await listFieldWork(viewer, target);
  const open = work.checkIns.some((entry) => entry.userId === viewer.userId && !entry.checkOutAt);
  return {
    openCheckIn: open,
    canDelete: work.canDelete,
    checkIns: work.checkIns.map((entry) => {
      const duration = entry.checkOutAt ? `${hoursBetween(entry.checkInAt, entry.checkOutAt).toFixed(2)} hrs` : "";
      return {
        id: entry.id,
        userName: entry.user.name,
        checkInAt: `${formatWhen(entry.checkInAt, true)}${duration ? ` · ${duration}` : ""}`,
        checkOutAt: entry.checkOutAt ? formatWhen(entry.checkOutAt, true) : null,
        checkInNote: entry.checkInNote,
        checkOutNote: entry.checkOutNote,
      };
    }),
    notes: work.notes.map((note) => ({
      id: note.id,
      body: note.body,
      userName: note.user.name,
      createdAt: formatWhen(note.createdAt, true),
    })),
    photos: work.photos.map((photo) => ({
      id: photo.id,
      category: photo.category,
      categoryLabel: PHOTO_CATEGORIES.find((item) => item.value === photo.category)?.label ?? "Other",
      caption: photo.caption,
      userName: photo.uploadedBy.name,
      createdAt: formatWhen(photo.createdAt, true),
    })),
  };
}
