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
