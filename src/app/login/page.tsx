import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { getViewer } from "@/server/viewer";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const viewer = await getViewer();
  if (viewer) redirect(viewer.role === "MASTER" ? "/master" : "/dashboard");
  const reset = (await searchParams).reset === "1";
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-16">
      <div className="w-full max-w-md">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/worqtra-logo-full.svg"
          alt="Worqtra"
          width={220}
          height={220}
          className="mx-auto mb-6 h-40 w-40 object-contain sm:h-44 sm:w-44"
        />
        <h1 className="font-serif text-4xl">Sign in</h1>
        {reset ? <p className="mt-3 text-sm text-moss">Your password was updated. Sign in with your new password.</p> : null}
        <div className="mt-6">
          <LoginForm />
        </div>
        <Link href="/forgot-password" className="mt-4 inline-block text-sm text-copper">
          Forgot password?
        </Link>
        <Link href="/signup" className="mt-2 block text-sm text-copper">
          Create a company workspace
        </Link>
        <Link href="/portal/login" className="mt-2 block text-sm text-copper">
          Client Portal Sign In
        </Link>
      </div>
    </main>
  );
}
