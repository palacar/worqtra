import type { NextConfig } from "next";

function publicHosts() {
  const hosts = new Set<string>();
  for (const raw of [process.env.NEXT_PUBLIC_APP_URL, process.env.RENDER_EXTERNAL_URL]) {
    if (!raw?.trim()) continue;
    try {
      const host = new URL(raw).host;
      if (host) hosts.add(host);
    } catch {
      // Ignore a malformed public URL and fall back to the request host.
    }
  }
  const renderHost = process.env.RENDER_EXTERNAL_HOSTNAME?.trim();
  if (renderHost) hosts.add(renderHost);
  return [...hosts];
}

const hosts = publicHosts();

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdfkit", "bcryptjs", "fflate"],
  experimental: {
    authInterrupts: true,
    serverActions: {
      bodySizeLimit: "8mb",
      ...(hosts.length ? { allowedOrigins: hosts } : {}),
    },
  },
  ...(hosts.length ? { allowedDevOrigins: hosts } : {}),
};

export default nextConfig;
