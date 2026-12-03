import type { NextConfig } from "next";

function tunnelHost() {
  const raw = process.env.NEXT_PUBLIC_APP_URL;
  if (!raw) return undefined;
  try {
    return new URL(raw).host || undefined;
  } catch {
    return undefined;
  }
}

const host = tunnelHost();

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdfkit", "bcryptjs"],
  experimental: {
    serverActions: {
      bodySizeLimit: "8mb",
      ...(host ? { allowedOrigins: [host] } : {}),
    },
  },
  ...(host ? { allowedDevOrigins: [host] } : {}),
};

export default nextConfig;
