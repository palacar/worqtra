import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { getViewer } from "@/server/viewer";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const viewer = await getViewer();
  if (viewer) redirect(viewer.role === "MASTER" ? "/master" : "/dashboard");
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-ink p-10 text-sand lg:flex">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-md bg-copper font-semibold text-white">W</span>
          <span className="font-serif text-2xl text-white">Worqtra</span>
        </div>
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-stone-500">For crews who remodel and repair homes</p>
          <h1 className="mt-3 max-w-md font-serif text-5xl leading-tight text-white">Quote it. Schedule it. Get paid.</h1>
          <p className="mt-4 max-w-md text-stone-400">
            Line Remodeling runs the company here. Other service companies subscribe to the same workspace, with their own clients, crew, and books.
          </p>
        </div>
        <p className="text-sm text-stone-500">Estimates and invoices stay branded to each company.</p>
      </section>
      <section className="flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-md">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-copper lg:hidden">Worqtra</p>
          <h1 className="font-serif text-4xl">Sign in</h1>
          <p className="mb-6 mt-2 text-sm text-stone-600">Use your company account. Platform billing lives on the master login.</p>
          <LoginForm />
          <Link href="/portal/login" className="mt-4 inline-block text-sm text-copper">
            Client Portal Sign In
          </Link>
        </div>
      </section>
    </main>
  );
}
