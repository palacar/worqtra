import fs from "fs";
import path from "path";
import { randomBytes } from "crypto";
import sharp from "sharp";
import { prisma } from "@/lib/db";
import { AuthError, assertCompany, type Viewer } from "@/lib/guards";
import { resolveUpload, uploadsRoot } from "@/lib/storage";

export async function listDocumentImages(companyId: string, documentType: string, documentId: string) {
  return prisma.documentImage.findMany({
    where: { companyId, documentType, documentId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
}

export async function saveDocumentImage(
  viewer: Viewer,
  input: { documentType: string; documentId: string; lineId?: string | null; caption?: string; file: File },
) {
  const companyId = assertCompany(viewer);
  if (viewer.role === "TECHNICIAN") throw new AuthError("Technicians cannot add document images.");
  const bytes = Buffer.from(await input.file.arrayBuffer());
  if (!bytes.length || bytes.length > 12 * 1024 * 1024) throw new AuthError("Upload a photo under 12 MB.");
  const compressed = await sharp(bytes).rotate().resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 72 }).toBuffer();
  const key = `${companyId}/doc-${randomBytes(8).toString("hex")}.jpg`;
  await fs.promises.mkdir(path.join(uploadsRoot(), companyId), { recursive: true });
  await fs.promises.writeFile(path.join(uploadsRoot(), key), compressed);
  const count = await prisma.documentImage.count({ where: { companyId, documentType: input.documentType, documentId: input.documentId, lineId: input.lineId || null } });
  return prisma.documentImage.create({
    data: {
      companyId,
      documentType: input.documentType,
      documentId: input.documentId,
      lineId: input.lineId || null,
      storageKey: key,
      caption: input.caption?.trim() ?? "",
      sortOrder: count,
    },
  });
}

export async function attachExistingImage(
  viewer: Viewer,
  input: { documentType: string; documentId: string; lineId?: string | null; storageKey: string; caption?: string },
) {
  const companyId = assertCompany(viewer);
  if (!input.storageKey.startsWith(`${companyId}/`)) throw new AuthError("That photo is not in your company.");
  const count = await prisma.documentImage.count({ where: { companyId, documentType: input.documentType, documentId: input.documentId } });
  return prisma.documentImage.create({
    data: {
      companyId,
      documentType: input.documentType,
      documentId: input.documentId,
      lineId: input.lineId || null,
      storageKey: input.storageKey,
      caption: input.caption?.trim() ?? "",
      sortOrder: count,
    },
  });
}

export async function sourcePhotos(viewer: Viewer, input: { clientId?: string | null; requestId?: string | null; jobId?: string | null }) {
  const companyId = assertCompany(viewer);
  const [field, files] = await Promise.all([
    prisma.fieldPhoto.findMany({
      where: {
        companyId,
        OR: [
          ...(input.requestId ? [{ requestId: input.requestId }] : []),
          ...(input.jobId ? [{ jobId: input.jobId }] : []),
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    input.clientId
      ? prisma.clientFile.findMany({ where: { companyId, clientId: input.clientId }, orderBy: { createdAt: "desc" }, take: 40 })
      : Promise.resolve([]),
  ]);
  return [
    ...field.map((photo) => ({ id: photo.id, storageKey: photo.storageKey, label: photo.caption || photo.originalName || "Job photo" })),
    ...files.filter((file) => file.mimeType.startsWith("image/")).map((file) => ({ id: file.id, storageKey: file.storageKey, label: file.originalName })),
  ];
}

export function imageFileResponse(storageKey: string) {
  const full = resolveUpload(storageKey);
  if (!full) return null;
  return fs.readFileSync(full);
}

export function imageBuffers(keys: string[]) {
  return keys.map((key) => imageFileResponse(key)).filter((image): image is NonNullable<typeof image> => image != null);
}
