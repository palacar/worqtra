import Link from "next/link";
import { ResetPasswordForm } from "@/components/reset-password-form";

export const metadata = { title: "Reset password" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const token = (await searchParams).token ?? "";
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-16">
      <div className="w-full max-w-md">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/worqtra-logo-full.svg" alt="Worqtra" width={220} height={220} className="mx-auto mb-6 h-32 w-32 object-contain" />
        <h1 className="font-serif text-4xl">Reset password</h1>
        <p className="mb-6 mt-2 text-sm text-stone-600">Choose a new password for your Worqtra account.</p>
        <ResetPasswordForm token={token} />
        <Link href="/login" className="mt-4 inline-block text-sm text-copper">
          Back to sign in
        </Link>
      </div>
    </main>
  );
}
