import Link from "next/link";
import { redirect } from "next/navigation";
import { ForgotPasswordForm } from "@/components/forgot-password-form";
import { getViewer } from "@/server/viewer";

export const metadata = { title: "Forgot password" };

export default async function ForgotPasswordPage() {
  const viewer = await getViewer();
  if (viewer) redirect(viewer.role === "MASTER" ? "/master" : "/dashboard");
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-16">
      <div className="w-full max-w-md">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/worqtra-logo-full.svg" alt="Worqtra" width={220} height={220} className="mx-auto mb-6 h-32 w-32 object-contain" />
        <h1 className="font-serif text-4xl">Forgot password</h1>
        <p className="mb-6 mt-2 text-sm text-stone-600">Enter your account email. If it matches a Worqtra user, we will send a reset link.</p>
        <ForgotPasswordForm />
        <Link href="/login" className="mt-4 inline-block text-sm text-copper">
          Back to sign in
        </Link>
      </div>
    </main>
  );
}
