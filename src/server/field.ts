import { randomBytes } from "crypto";
import fs from "fs";
import path from "path";
import { zipSync } from "fflate";
import type { FieldCheckInOutcome, FieldPhotoCategory } from "@prisma/client";
import { prisma } from "@/lib/db";
import { parseClockLocation, type ClockLocationInput } from "@/lib/clock-location";
import { formatAddress } from "@/lib/format";
import { accessRole, AuthError, ForbiddenError, assertCompany, canEditTimesheets, type Viewer } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { mimeForKey, resolveUpload, uploadsRoot } from "@/lib/storage";
import { technicianSeesJob } from "@/server/scope";
import { technicianSeesRequest } from "@/server/requests";
import { requireActiveCompany } from "@/server/scope";
import { notifyUsers, officeRecipients } from "@/server/notifications";
import { emailBaseUrl } from "@/server/url";

export const FIELD_OUTCOMES: FieldCheckInOutcome[] = ["COMPLETED", "RETURN_TRIP_NEEDED", "QUOTE_NEEDED"];

export function parseFieldOutcome(value: string | null | undefined): FieldCheckInOutcome {
  if (value === "COMPLETED" || value === "RETURN_TRIP_NEEDED" || value === "QUOTE_NEEDED") return value;
  throw new AuthError("Choose Completed, Return trip needed, or Quote needed.");
}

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
  return { companyId, jobId: null as string | null, requestId: request.id, label: request.title };
}

export async function listFieldWork(viewer: Viewer, target: FieldTarget) {
  const scope = await requireFieldTarget(viewer, target);
  const where = { companyId: scope.companyId, ...targetWhere(target) };
  const [checkIns, notes, photos] = await Promise.all([
    prisma.fieldCheckIn.findMany({
      where,
      include: { user: true, audits: { include: { actor: { select: { name: true } } }, orderBy: { createdAt: "desc" } } },
      orderBy: { checkInAt: "desc" },
    }),
    prisma.fieldNote.findMany({ where, include: { user: true }, orderBy: { createdAt: "desc" } }),
    prisma.fieldPhoto.findMany({ where, include: { uploadedBy: true }, orderBy: { createdAt: "desc" } }),
  ]);
  return {
    checkIns,
    notes,
    photos,
    canDelete: viewer.role === "ADMIN" || viewer.role === "MANAGER",
    canEditCheckIns: canEditTimesheets(viewer),
  };
}

async function resolveFieldLocation(companyId: string, input?: ClockLocationInput | null) {
  const location = parseClockLocation(input);
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { requireClockLocation: true } });
  if (location.unavailable && company?.requireClockLocation !== false) {
    throw new AuthError("Location is required to check in or out. Enable Location for this browser or home-screen app, then retry.");
  }
  return location;
}

async function assertClockedInForJob(viewer: Viewer, companyId: string) {
  if (viewer.role !== "TECHNICIAN") return;
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { requireClockInBeforeJobCheckIn: true },
  });
  if (!company?.requireClockInBeforeJobCheckIn) return;
  const openShift = await prisma.timeEntry.findFirst({
    where: { companyId, userId: viewer.userId, status: "OPEN" },
    select: { id: true },
  });
  if (!openShift) {
    throw new AuthError("Clock in to General shift before checking into this job.");
  }
}

export async function checkIn(
  viewer: Viewer,
  target: FieldTarget,
  note: string,
  photo?: File | null,
  locationInput?: ClockLocationInput | null,
) {
  const scope = await requireFieldTarget(viewer, target);
  await requireActiveCompany(scope.companyId, viewer);
  await assertClockedInForJob(viewer, scope.companyId);
  const open = await prisma.fieldCheckIn.findFirst({
    where: { companyId: scope.companyId, userId: viewer.userId, checkOutAt: null },
  });
  if (open) {
    throw new AuthError(
      open.jobId === scope.jobId && open.requestId === scope.requestId
        ? "You are already checked in here. Check out before starting another visit."
        : "You are already checked into another job. Check out there before starting another visit.",
    );
  }
  const location = await resolveFieldLocation(scope.companyId, locationInput);
  const entry = await prisma.fieldCheckIn.create({
    data: {
      companyId: scope.companyId,
      jobId: scope.jobId,
      requestId: scope.requestId,
      userId: viewer.userId,
      checkInAt: new Date(),
      checkInNote: note.trim(),
      checkInLat: location.lat,
      checkInLng: location.lng,
      checkInAccuracy: location.accuracy,
      checkInCapturedAt: location.capturedAt,
      checkInLocationUnavailable: location.unavailable,
      checkInLocationReason: location.reason,
    },
  });
  if (scope.jobId) {
    const job = await prisma.job.findFirst({ where: { id: scope.jobId, companyId: scope.companyId } });
    if (job && (job.status === "UNSCHEDULED" || job.status === "SCHEDULED")) {
      await prisma.job.update({ where: { id: job.id }, data: { status: "IN_PROGRESS" } });
    }
  }
  if (photo && photo.size > 0) {
    await saveFieldPhoto(viewer, target, photo, "CHECK_IN", note, entry.id);
  }
  return entry;
}

async function completeCurrentVisit(companyId: string, target: FieldTarget, userId: string) {
  const visit = await prisma.visit.findFirst({
    where: {
      companyId,
      status: "SCHEDULED",
      ...(target.jobId ? { jobId: target.jobId } : { requestId: target.requestId ?? undefined }),
      OR: [{ technicianId: userId }, { technicianId: null }],
    },
    orderBy: { startsAt: "asc" },
  });
  if (visit) {
    await prisma.visit.update({ where: { id: visit.id }, data: { status: "COMPLETED" } });
  }
  if (!target.jobId) return;
  const remaining = await prisma.visit.count({
    where: { companyId, jobId: target.jobId, status: "SCHEDULED" },
  });
  if (remaining === 0) {
    await prisma.job.update({
      where: { id: target.jobId },
      data: { status: "COMPLETED", returnTripNeeded: false },
    });
    const { sendJobClosureFollowUp } = await import("@/server/client-followups");
    await sendJobClosureFollowUp(target.jobId).catch(() => null);
  }
}

async function notifyOfficeOutcome(input: {
  companyId: string;
  jobId: string | null;
  requestId: string | null;
  techName: string;
  outcome: FieldCheckInOutcome;
  notes: string;
  checkInId: string;
}) {
  if (input.outcome !== "RETURN_TRIP_NEEDED" && input.outcome !== "QUOTE_NEEDED") return;
  const recipients = await officeRecipients(input.companyId);
  const job = input.jobId
    ? await prisma.job.findFirst({
        where: { id: input.jobId, companyId: input.companyId },
        include: { client: true, property: true },
      })
    : null;
  const request = input.requestId
    ? await prisma.request.findFirst({
        where: { id: input.requestId, companyId: input.companyId },
        include: { client: true, property: true },
      })
    : null;
  const photos = await prisma.fieldPhoto.findMany({
    where: { companyId: input.companyId, checkInId: input.checkInId },
    orderBy: { createdAt: "asc" },
  });
  const recordLabel = job ? `${job.number} · ${job.title}` : request ? request.title : "Visit";
  const clientName = job?.client.name ?? request?.client.name ?? "";
  const property = job?.property ?? request?.property ?? null;
  const address = property ? formatAddress(property).replaceAll("\n", ", ") : "No property on file";
  const href = job ? `/jobs/${job.id}` : request ? `/requests/${request.id}` : "/jobs";
  const base = emailBaseUrl();
  const photoLines =
    photos.length === 0
      ? "Photos: none"
      : `Photos:\n${photos.map((photo, index) => `${index + 1}. ${photo.caption || photo.originalName} ${base}/api/field/photos/${photo.id}`).join("\n")}`;
  const title = input.outcome === "QUOTE_NEEDED" ? `Quote needed · ${recordLabel}` : `Return trip needed · ${recordLabel}`;
  const action =
    input.outcome === "QUOTE_NEEDED"
      ? "A technician checked out and marked Quote needed. Review the job and follow up with a quote."
      : "A technician checked out and marked Return trip needed. Schedule another visit.";
  const body = [
    action,
    `Job: ${recordLabel}`,
    `Client: ${clientName}`,
    `Property: ${address}`,
    `Technician: ${input.techName}`,
    `Notes: ${input.notes.trim() || "None"}`,
    photoLines,
    `Open: ${base}${href}`,
  ].join("\n");
  await notifyUsers({
    companyId: input.companyId,
    userIds: recipients.map((user) => user.id),
    event: input.outcome === "QUOTE_NEEDED" ? "quoteNeeded" : "returnTripNeeded",
    title,
    body,
    href,
  });
}

async function applyCheckoutOutcome(
  viewer: Viewer,
  target: FieldTarget,
  companyId: string,
  outcome: FieldCheckInOutcome,
  notes: string,
  checkInId: string,
) {
  if (target.jobId) {
    await prisma.job.update({
      where: { id: target.jobId },
      data: {
        lastFieldOutcome: outcome,
        returnTripNeeded: outcome === "RETURN_TRIP_NEEDED",
      },
    });
  }
  if (target.requestId) {
    await prisma.request.update({
      where: { id: target.requestId },
      data: { lastFieldOutcome: outcome },
    });
  }
  if (outcome === "COMPLETED") {
    await completeCurrentVisit(companyId, target, viewer.userId);
  }
  await notifyOfficeOutcome({
    companyId,
    jobId: target.jobId ?? null,
    requestId: target.requestId ?? null,
    techName: viewer.name,
    outcome,
    notes,
    checkInId,
  });
}

export async function checkOut(
  viewer: Viewer,
  target: FieldTarget,
  note: string,
  photo?: File | null,
  outcomeInput?: string | null,
  locationInput?: ClockLocationInput | null,
) {
  const scope = await requireFieldTarget(viewer, target);
  await requireActiveCompany(scope.companyId, viewer);
  const outcome = parseFieldOutcome(outcomeInput);
  const open = await prisma.fieldCheckIn.findFirst({
    where: { companyId: scope.companyId, userId: viewer.userId, checkOutAt: null, ...targetWhere(target) },
  });
  if (!open) throw new AuthError("You are not checked in here.");
  const location = await resolveFieldLocation(scope.companyId, locationInput);
  const entry = await prisma.fieldCheckIn.update({
    where: { id: open.id },
    data: {
      checkOutAt: new Date(),
      checkOutNote: note.trim(),
      outcome,
      checkOutLat: location.lat,
      checkOutLng: location.lng,
      checkOutAccuracy: location.accuracy,
      checkOutCapturedAt: location.capturedAt,
      checkOutLocationUnavailable: location.unavailable,
      checkOutLocationReason: location.reason,
    },
  });
  if (photo && photo.size > 0) {
    await saveFieldPhoto(viewer, target, photo, "CHECK_OUT", note, entry.id);
  }
  await applyCheckoutOutcome(viewer, target, scope.companyId, outcome, note, entry.id);
  return entry;
}

function assertCheckInEditor(viewer: Viewer) {
  if (!canEditTimesheets(viewer)) throw new ForbiddenError("You cannot edit or delete check-in records.");
}

function checkInSnapshot(entry: {
  checkInAt: Date;
  checkOutAt: Date | null;
  checkInNote: string;
  checkOutNote: string;
  outcome: FieldCheckInOutcome | null;
}) {
  return {
    checkInAt: entry.checkInAt.toISOString(),
    checkOutAt: entry.checkOutAt?.toISOString() ?? null,
    checkInNote: entry.checkInNote,
    checkOutNote: entry.checkOutNote,
    outcome: entry.outcome,
  };
}

export async function updateFieldCheckIn(
  viewer: Viewer,
  id: string,
  input: { checkInAt?: Date; checkOutAt?: Date | null; checkInNote?: string; checkOutNote?: string; outcome?: string | null; reason?: string },
) {
  assertCheckInEditor(viewer);
  const companyId = assertCompany(viewer);
  await requireActiveCompany(companyId, viewer);
  const entry = await prisma.fieldCheckIn.findFirst({ where: { id, companyId } });
  if (!entry) throw new AuthError("That check-in is not in your company.");
  await requireFieldTarget(viewer, { jobId: entry.jobId, requestId: entry.requestId });
  const checkInAt = input.checkInAt ?? entry.checkInAt;
  const checkOutAt = input.checkOutAt === undefined ? entry.checkOutAt : input.checkOutAt;
  if (checkOutAt && checkOutAt <= checkInAt) throw new AuthError("The check-out time has to be after check-in.");
  const outcome = input.outcome === undefined ? entry.outcome : input.outcome ? parseFieldOutcome(input.outcome) : null;
  const updated = await prisma.fieldCheckIn.update({
    where: { id },
    data: {
      checkInAt,
      checkOutAt,
      checkInNote: input.checkInNote === undefined ? entry.checkInNote : input.checkInNote.trim(),
      checkOutNote: input.checkOutNote === undefined ? entry.checkOutNote : input.checkOutNote.trim(),
      outcome,
    },
  });
  await prisma.fieldCheckInAudit.create({
    data: {
      companyId,
      fieldCheckInId: entry.id,
      actorUserId: viewer.userId,
      action: "EDIT",
      reason: input.reason?.trim() || "",
      before: checkInSnapshot(entry),
      after: checkInSnapshot(updated),
    },
  });
  return updated;
}

export async function deleteFieldCheckIn(viewer: Viewer, id: string, reason?: string) {
  assertCheckInEditor(viewer);
  const companyId = assertCompany(viewer);
  await requireActiveCompany(companyId, viewer);
  const entry = await prisma.fieldCheckIn.findFirst({ where: { id, companyId } });
  if (!entry) throw new AuthError("That check-in is not in your company.");
  await requireFieldTarget(viewer, { jobId: entry.jobId, requestId: entry.requestId });
  await prisma.fieldCheckInAudit.create({
    data: {
      companyId,
      fieldCheckInId: entry.id,
      actorUserId: viewer.userId,
      action: "DELETE",
      reason: reason?.trim() || "",
      before: checkInSnapshot(entry),
    },
  });
  await prisma.fieldPhoto.updateMany({ where: { checkInId: entry.id }, data: { checkInId: null } });
  await prisma.fieldCheckIn.delete({ where: { id: entry.id } });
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
