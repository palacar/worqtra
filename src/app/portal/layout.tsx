export const metadata = {
  title: { default: "Client Portal", template: "%s · Client Portal", absolute: "Client Portal" },
  applicationName: "Client Portal",
  appleWebApp: { capable: true, title: "Client Portal", statusBarStyle: "default" as const },
  manifest: null,
  icons: {
    icon: [{ url: "/portal/icon", sizes: "32x32", type: "image/png" }],
    apple: [{ url: "/portal/icon", sizes: "32x32", type: "image/png" }],
  },
};

export default function ClientPortalLayout({ children }: { children: React.ReactNode }) {
  return children;
}
