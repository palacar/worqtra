export function GET() {
  return Response.json(
    {
      name: "Document",
      short_name: "Document",
      start_url: "/",
      display: "standalone",
      background_color: "#ffffff",
      theme_color: "#334155",
      icons: [{ src: "/p/icon", sizes: "32x32", type: "image/png" }],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
