import { randomBytes } from "crypto";
import fs from "fs";
import path from "path";
import { AuthError } from "@/lib/guards";

export function uploadsRoot() {
  const configured = process.env.UPLOADS_DIR?.trim();
  if (configured) return path.resolve(configured);
  return path.resolve(process.cwd(), "storage", "uploads");
}

export function resolveUpload(key: string) {
  if (!/^[a-zA-Z0-9_-]+\/[a-zA-Z0-9._-]+$/.test(key)) return null;
  const root = uploadsRoot();
  const full = path.resolve(root, key);
  if (!full.startsWith(root + path.sep)) return null;
  if (!fs.existsSync(full)) return null;
  return full;
}

export async function saveUpload(
  companyId: string,
  file: File,
  opts: { prefix: string; maxBytes: number; allowed: string[] },
) {
  if (!opts.allowed.includes(file.type)) {
    throw new AuthError("Upload a PNG, JPG, WEBP, or PDF.");
  }
  if (file.size <= 0 || file.size > opts.maxBytes) {
    throw new AuthError("That file is empty or too large.");
  }
  const ext =
    file.type === "image/png"
      ? "png"
      : file.type === "image/webp"
        ? "webp"
        : file.type === "application/pdf"
          ? "pdf"
          : "jpg";
  const key = `${companyId}/${opts.prefix}-${randomBytes(8).toString("hex")}.${ext}`;
  const root = uploadsRoot();
  await fs.promises.mkdir(path.join(root, companyId), { recursive: true });
  await fs.promises.writeFile(path.join(root, key), Buffer.from(await file.arrayBuffer()));
  return key;
}

export function removeUpload(key: string | null | undefined) {
  if (!key) return;
  const full = resolveUpload(key);
  if (!full) return;
  fs.rmSync(full, { force: true });
}

export function readUploadDataUrl(key: string | null | undefined) {
  if (!key) return null;
  const full = resolveUpload(key);
  if (!full) return null;
  const ext = key.split(".").pop()?.toLowerCase();
  const mime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : ext === "pdf" ? "application/pdf" : "image/jpeg";
  const buf = fs.readFileSync(full);
  return `data:${mime};base64,${buf.toString("base64")}`;
}

export function companyLogoSrc(company: { id: string; logoPath: string | null | undefined }) {
  if (!company.logoPath) return null;
  const file = company.logoPath.split("/")[1] ?? company.logoPath;
  return `/api/p/logo/${company.id}?v=${encodeURIComponent(file)}`;
}

export function mimeForKey(key: string) {
  const ext = key.split(".").pop()?.toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "pdf") return "application/pdf";
  return "image/jpeg";
}
