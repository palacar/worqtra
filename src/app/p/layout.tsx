export const metadata = {
  title: { default: "Estimate", template: "%s", absolute: "Estimate" },
  applicationName: "Estimate",
  appleWebApp: { capable: true, title: "Estimate", statusBarStyle: "default" as const },
  manifest: "/p/manifest",
  icons: {
    icon: [{ url: "/p/icon", sizes: "32x32", type: "image/png" }],
    apple: [{ url: "/p/icon", sizes: "32x32", type: "image/png" }],
  },
};

export const viewport = { themeColor: "#334155" };

export default function PublicDocumentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
