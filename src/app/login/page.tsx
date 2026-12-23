import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { getViewer } from "@/server/viewer";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const viewer = await getViewer();
  if (viewer) redirect(viewer.role === "MASTER" ? "/master" : "/dashboard");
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
        <div className="mt-6">
          <LoginForm />
        </div>
        <Link href="/signup" className="mt-4 inline-block text-sm text-copper">
          Create a company workspace
        </Link>
        <Link href="/portal/login" className="mt-2 block text-sm text-copper">
          Client Portal Sign In
        </Link>
      </div>
    </main>
  );
}
