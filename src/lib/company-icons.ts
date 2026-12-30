import sharp from "sharp";
import { onBrandText } from "@/lib/format";
import { resolveUpload } from "@/lib/storage";

export const COMPANY_ICON_SIZES = [32, 180, 192, 512] as const;

export function companyInitials(name: string) {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const letters = `${parts[0]?.[0] ?? "C"}${parts[1]?.[0] ?? ""}`.toUpperCase();
  return letters || "C";
}

function escapeXml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

function initialsSvg(name: string, brandColor: string, size: number) {
  const background = /^#[0-9a-fA-F]{6}$/.test(brandColor) ? brandColor : "#334155";
  const fill = onBrandText(background);
  const letters = escapeXml(companyInitials(name));
  const fontSize = letters.length > 1 ? Math.round(size * 0.38) : Math.round(size * 0.46);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <rect width="${size}" height="${size}" fill="${background}"/>
    <text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle" font-family="Arial, sans-serif" font-size="${fontSize}" font-weight="700" fill="${fill}">${letters}</text>
  </svg>`);
}

export async function renderCompanyIcon(
  company: { name: string; brandColor: string; logoPath: string | null },
  size: number,
) {
  const canvas = sharp({
    create: { width: size, height: size, channels: 3, background: "#ffffff" },
  });
  const logoFile = company.logoPath ? resolveUpload(company.logoPath) : null;
  if (logoFile) {
    const padding = Math.round(size * 0.12);
    const logo = await sharp(logoFile)
      .resize(size - padding * 2, size - padding * 2, { fit: "contain", background: "#ffffff" })
      .png()
      .toBuffer();
    return canvas
      .composite([{ input: logo, gravity: "centre" }])
      .flatten({ background: "#ffffff" })
      .removeAlpha()
      .png()
      .toBuffer();
  }
  return sharp(initialsSvg(company.name, company.brandColor, size))
    .flatten({ background: company.brandColor || "#334155" })
    .removeAlpha()
    .png()
    .toBuffer();
}

export function companyIconPath(companyId: string, size: number) {
  return `/api/p/icon/${companyId}/${size}`;
}

export function companyManifestPath(companyId: string) {
  return `/api/p/manifest/${companyId}`;
}

export function companyIconMetadata(company: { id: string; name: string; brandColor: string }) {
  return {
    applicationName: company.name,
    appleWebApp: { capable: true, title: company.name, statusBarStyle: "default" as const },
    manifest: companyManifestPath(company.id),
    icons: {
      icon: [
        { url: companyIconPath(company.id, 32), sizes: "32x32", type: "image/png" },
        { url: companyIconPath(company.id, 192), sizes: "192x192", type: "image/png" },
      ],
      apple: [{ url: companyIconPath(company.id, 180), sizes: "180x180", type: "image/png" }],
    },
  };
}
