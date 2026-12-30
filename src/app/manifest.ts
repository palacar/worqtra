import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Worqtra",
    short_name: "Worqtra",
    description: "Estimates, scheduling, and books for home-service companies.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0E1C36",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
