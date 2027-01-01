import { headers } from "next/headers";

export function configuredAppUrl() {
  const explicit = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "");
  if (explicit) return explicit;
  const render = process.env.RENDER_EXTERNAL_URL?.trim().replace(/\/$/, "");
  if (render) return render;
  return "";
}

export async function appBaseUrl() {
  const configured = configuredAppUrl();
  if (configured) return configured;
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host") ?? "127.0.0.1:43123";
  const proto = headerList.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

export function emailBaseUrl(explicit?: string) {
  const raw = (explicit || configuredAppUrl() || "").replace(/\/$/, "");
  const unsafe = !raw || /localhost|127\.0\.0\.1|onrender\.com/i.test(raw);
  if (!unsafe) return raw;
  if (process.env.RENDER || process.env.NODE_ENV === "production") return "https://app.worqtra.com";
  return raw || "http://127.0.0.1:43123";
}

export function safeNextPath(value: string | null | undefined) {
  const next = (value ?? "").trim();
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/login")) return "";
  return next;
}
