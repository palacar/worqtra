import Link from "next/link";
import { PortalLoginForm } from "@/components/portal-login-form";

export const metadata = {
  title: { absolute: "Client Portal" },
  applicationName: "Client Portal",
  description: "Sign in to review quotes, invoices, and appointments.",
  manifest: "/portal/manifest",
  icons: {
    icon: [{ url: "/portal/icon", sizes: "32x32", type: "image/png" }],
    apple: [{ url: "/portal/icon", sizes: "32x32", type: "image/png" }],
  },
};

export default async function PortalLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4">
      <div className="w-full max-w-md rounded-xl border border-[#e2e8f0] bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-copper">Client portal</p>
        <h1 className="mt-2 font-serif text-4xl text-[#0f172a]">Sign in</h1>
        <p className="mt-2 mb-6 text-sm text-[#64748b]">Enter the email your contractor has on file. We will send a link that opens your portal.</p>
        {error === "expired" ? <p className="mb-4 text-sm text-red-700">That sign-in link is invalid or has expired. Request a new one.</p> : null}
        <PortalLoginForm />
        <Link href="/login" className="mt-6 inline-block text-sm text-copper">
          Company sign in
        </Link>
      </div>
    </main>
  );
}
