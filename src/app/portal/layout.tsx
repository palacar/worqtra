export const metadata = {
  title: { default: "Client Portal", template: "%s · Client Portal", absolute: "Client Portal" },
  applicationName: "Client Portal",
  appleWebApp: { capable: true, title: "Client Portal", statusBarStyle: "default" as const },
  manifest: "/portal/manifest",
  icons: {
    icon: [{ url: "/portal/icon", sizes: "32x32", type: "image/png" }],
    apple: [{ url: "/portal/icon", sizes: "32x32", type: "image/png" }],
  },
};

export const viewport = { themeColor: "#334155" };

export default function ClientPortalLayout({ children }: { children: React.ReactNode }) {
  return children;
}
