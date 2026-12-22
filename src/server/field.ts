import { randomBytes } from "crypto";
import fs from "fs";
import path from "path";
import { zipSync } from "fflate";
import type { FieldPhotoCategory } from "@prisma/client";
import { prisma } from "@/lib/db";
import { accessRole, AuthError, assertCompany, type Viewer } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { mimeForKey, resolveUpload, uploadsRoot } from "@/lib/storage";
import { technicianSeesJob } from "@/server/scope";
import { technicianSeesRequest } from "@/server/requests";
import { requireActiveCompany } from "@/server/scope";

export const PHOTO_CATEGORIES: { value: FieldPhotoCategory; label: string; file: string }[] = [
  { value: "CHECK_IN", label: "Check-in (Front of house)", file: "checkin-front-of-house" },
  { value: "PROGRESS", label: "Work / Progress", file: "work" },
  { value: "CHECK_OUT", label: "After / Check-out", file: "checkout" },
  { value: "OTHER", label: "Other", file: "other" },
];

const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

export type FieldTarget = { jobId?: string | null; requestId?: string | null };

function targetWhere(target: FieldTarget) {
  if (target.jobId) return { jobId: target.jobId };
  if (target.requestId) return { requestId: target.requestId };
  throw new AuthError("Choose a job or a request.");
}

export async function requireFieldTarget(viewer: Viewer, target: FieldTarget) {
  const companyId = assertCompany(viewer);
  if (target.jobId && target.requestId) throw new AuthError("Choose a job or a request.");
  if (target.jobId) {
    const job = await prisma.job.findFirst({
      where: { id: target.jobId, companyId },
      include: { visits: { select: { technicianId: true } }, timeEntries: { select: { userId: true } } },
    });
    if (!job) throw new AuthError("That job is not in your company.");
    if (viewer.role === "TECHNICIAN" && !technicianSeesJob(job, viewer.userId)) {
      throw new AuthError("That job is not assigned to you.");
    }
    if (viewer.role !== "TECHNICIAN" && !can(accessRole(viewer), "jobs.view")) {
      throw new AuthError("Your role cannot do that.");
    }
    return { companyId, jobId: job.id, requestId: null as string | null, label: job.number };
  }
  if (!target.requestId) throw new AuthError("Choose a job or a request.");
  const request = await prisma.request.findFirst({ where: { id: target.requestId, companyId } });
  if (!request) throw new AuthError("That request is not in your company.");
  if (viewer.role === "TECHNICIAN") {
    const allowed = await technicianSeesRequest(companyId, request.id, viewer.userId);
    if (!allowed) throw new AuthError("That request is not assigned to you.");
  } else if (!can(accessRole(viewer), "pipeline.view")) {
    throw new AuthError("Your role cannot do that.");
  }
  return { companyId, jobId: null as string | null, requestId: request.id, label: request.number };
}

export async function listFieldWork(viewer: Viewer, target: FieldTarget) {
  const scope = await requireFieldTarget(viewer, target);
  const where = { companyId: scope.companyId, ...targetWhere(target) };
  const [checkIns, notes, photos] = await Promise.all([
    prisma.fieldCheckIn.findMany({ where, include: { user: true }, orderBy: { checkInAt: "desc" } }),
    prisma.fieldNote.findMany({ where, include: { user: true }, orderBy: { createdAt: "desc" } }),
    prisma.fieldPhoto.findMany({ where, include: { uploadedBy: true }, orderBy: { createdAt: "desc" } }),
  ]);
  return { checkIns, notes, photos, canDelete: viewer.role === "ADMIN" || viewer.role === "MANAGER" };
}

export async function checkIn(
  viewer: Viewer,
  target: FieldTarget,
  note: string,
  photo?: File | null,
) {
  const scope = await requireFieldTarget(viewer, target);
  await requireActiveCompany(scope.companyId, viewer);
  const open = await prisma.fieldCheckIn.findFirst({
    where: { companyId: scope.companyId, userId: viewer.userId, checkOutAt: null, ...targetWhere(target) },
  });
  if (open) throw new AuthError("You are already checked in here. Check out before starting another visit.");
  const entry = await prisma.fieldCheckIn.create({
    data: {
      companyId: scope.companyId,
      jobId: scope.jobId,
      requestId: scope.requestId,
      userId: viewer.userId,
      checkInNote: note.trim(),
    },
  });
  if (photo && photo.size > 0) {
    await saveFieldPhoto(viewer, target, photo, "CHECK_IN", note, entry.id);
  }
  return entry;
}

export async function checkOut(viewer: Viewer, target: FieldTarget, note: string, photo?: File | null) {
  const scope = await requireFieldTarget(viewer, target);
  await requireActiveCompany(scope.companyId, viewer);
  const open = await prisma.fieldCheckIn.findFirst({
    where: { companyId: scope.companyId, userId: viewer.userId, checkOutAt: null, ...targetWhere(target) },
  });
  if (!open) throw new AuthError("You are not checked in here.");
  const entry = await prisma.fieldCheckIn.update({
    where: { id: open.id },
    data: { checkOutAt: new Date(), checkOutNote: note.trim() },
  });
  if (photo && photo.size > 0) {
    await saveFieldPhoto(viewer, target, photo, "CHECK_OUT", note, entry.id);
  }
  return entry;
}

export async function addFieldNote(viewer: Viewer, target: FieldTarget, body: string) {
  const scope = await requireFieldTarget(viewer, target);
  await requireActiveCompany(scope.companyId, viewer);
  const text = body.trim();
  if (!text) throw new AuthError("Write a field note.");
  return prisma.fieldNote.create({
    data: {
      companyId: scope.companyId,
      jobId: scope.jobId,
      requestId: scope.requestId,
      userId: viewer.userId,
      body: text,
    },
  });
}

function extensionFor(file: File) {
  if (file.type === "image/png" || file.name.toLowerCase().endsWith(".png")) return { ext: "png", mime: "image/png" };
  if (file.type === "image/webp" || file.name.toLowerCase().endsWith(".webp")) return { ext: "webp", mime: "image/webp" };
  return { ext: "jpg", mime: "image/jpeg" };
}

export async function saveFieldPhoto(
  viewer: Viewer,
  target: FieldTarget,
  file: File,
  category: FieldPhotoCategory,
  caption: string,
  checkInId?: string | null,
) {
  const scope = await requireFieldTarget(viewer, target);
  await requireActiveCompany(scope.companyId, viewer);
  const kind = extensionFor(file);
  const typeOk = !file.type || ALLOWED.has(file.type) || file.type === "image/jpg";
  if (!typeOk) throw new AuthError("Upload a JPG, PNG, or WEBP photo.");
  if (file.size <= 0 || file.size > MAX_PHOTO_BYTES) throw new AuthError("That photo is empty or larger than 8 MB.");
  const key = `${scope.companyId}/field-${randomBytes(8).toString("hex")}.${kind.ext}`;
  const root = uploadsRoot();
  await fs.promises.mkdir(path.join(root, scope.companyId), { recursive: true });
  await fs.promises.writeFile(path.join(root, key), Buffer.from(await file.arrayBuffer()));
  return prisma.fieldPhoto.create({
    data: {
      companyId: scope.companyId,
      jobId: scope.jobId,
      requestId: scope.requestId,
      checkInId: checkInId || null,
      uploadedById: viewer.userId,
      category,
      caption: caption.trim(),
      storageKey: key,
      mimeType: kind.mime,
      originalName: file.name || `photo.${kind.ext}`,
    },
  });
}

export async function updateFieldNote(viewer: Viewer, noteId: string, body: string) {
  if (viewer.role === "TECHNICIAN") throw new AuthError("Technicians cannot edit notes.");
  const companyId = assertCompany(viewer);
  await requireActiveCompany(companyId, viewer);
  const note = await prisma.fieldNote.findFirst({ where: { id: noteId, companyId } });
  if (!note) throw new AuthError("That note is not in your company.");
  await requireFieldTarget(viewer, { jobId: note.jobId, requestId: note.requestId });
  const text = body.trim();
  if (!text) throw new AuthError("Write a field note.");
  return prisma.fieldNote.update({ where: { id: note.id }, data: { body: text } });
}

export async function deleteFieldNote(viewer: Viewer, noteId: string) {
  if (viewer.role === "TECHNICIAN") throw new AuthError("Technicians cannot delete notes.");
  const companyId = assertCompany(viewer);
  await requireActiveCompany(companyId, viewer);
  const note = await prisma.fieldNote.findFirst({ where: { id: noteId, companyId } });
  if (!note) throw new AuthError("That note is not in your company.");
  await requireFieldTarget(viewer, { jobId: note.jobId, requestId: note.requestId });
  await prisma.fieldNote.delete({ where: { id: note.id } });
}

export async function deleteFieldPhoto(viewer: Viewer, photoId: string) {
  const companyId = assertCompany(viewer);
  if (viewer.role !== "ADMIN" && viewer.role !== "MANAGER") {
    throw new AuthError("Only an admin or manager can delete a photo.");
  }
  await requireActiveCompany(companyId, viewer);
  const photo = await prisma.fieldPhoto.findFirst({ where: { id: photoId, companyId } });
  if (!photo) throw new AuthError("That photo is not in your company.");
  await requireFieldTarget(viewer, { jobId: photo.jobId, requestId: photo.requestId });
  await prisma.fieldPhoto.delete({ where: { id: photo.id } });
  const full = resolveUpload(photo.storageKey);
  if (full) fs.rmSync(full, { force: true });
}

export async function loadFieldPhoto(viewer: Viewer, photoId: string) {
  const companyId = assertCompany(viewer);
  const photo = await prisma.fieldPhoto.findFirst({ where: { id: photoId, companyId } });
  if (!photo) throw new AuthError("That photo is not in your company.");
  await requireFieldTarget(viewer, { jobId: photo.jobId, requestId: photo.requestId });
  const full = resolveUpload(photo.storageKey);
  if (!full) throw new AuthError("That photo file is missing.");
  return { photo, full, mime: photo.mimeType || mimeForKey(photo.storageKey) };
}

export function photoDownloadName(photo: { category: FieldPhotoCategory; storageKey: string }, index: number) {
  const meta = PHOTO_CATEGORIES.find((item) => item.value === photo.category) ?? PHOTO_CATEGORIES[3];
  const ext = photo.storageKey.split(".").pop() || "jpg";
  return `${meta.file}-${index}.${ext}`;
}

export async function buildPhotoZip(viewer: Viewer, target: FieldTarget) {
  const scope = await requireFieldTarget(viewer, target);
  const photos = await prisma.fieldPhoto.findMany({
    where: { companyId: scope.companyId, ...targetWhere(target) },
    orderBy: { createdAt: "asc" },
  });
  if (photos.length === 0) throw new AuthError("There are no photos to download.");
  const files: Record<string, Uint8Array> = {};
  const counts: Record<string, number> = {};
  for (const photo of photos) {
    const full = resolveUpload(photo.storageKey);
    if (!full) continue;
    counts[photo.category] = (counts[photo.category] ?? 0) + 1;
    const name = photoDownloadName(photo, counts[photo.category]);
    files[name] = new Uint8Array(await fs.promises.readFile(full));
  }
  if (Object.keys(files).length === 0) throw new AuthError("There are no photos to download.");
  return { bytes: zipSync(files), filename: `${scope.label}-photos.zip` };
}
