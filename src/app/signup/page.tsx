import Link from "next/link";
import { redirect } from "next/navigation";
import { SignupForm } from "@/components/signup-form";
import { getViewer } from "@/server/viewer";

export const metadata = { title: "Create a workspace" };

export default async function SignupPage() {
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
          className="mx-auto mb-6 h-32 w-32 object-contain"
        />
        <h1 className="font-serif text-4xl">Create a workspace</h1>
        <p className="mb-6 mt-2 text-sm text-stone-600">
          Worqtra operates the platform. Your company gets its own isolated workspace for admins, managers, technicians, clients, jobs, estimates, and invoices.
        </p>
        <SignupForm />
        <Link href="/login" className="mt-4 inline-block text-sm text-copper">
          Already have an account? Sign in
        </Link>
      </div>
    </main>
  );
}
