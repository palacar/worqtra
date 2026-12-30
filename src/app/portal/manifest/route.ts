export function GET() {
  return Response.json(
    {
      name: "Client Portal",
      short_name: "Portal",
      start_url: "/portal",
      display: "standalone",
      background_color: "#ffffff",
      theme_color: "#334155",
      icons: [{ src: "/portal/icon", sizes: "32x32", type: "image/png" }],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
