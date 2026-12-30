import Link from "next/link";
import { redirect } from "next/navigation";
import { SignupForm } from "@/components/signup-form";
import { parseSignupPlan, stripeCheckoutReady } from "@/lib/signup-quote";
import { getViewer } from "@/server/viewer";

export const metadata = { title: "Create a workspace" };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await getViewer();
  if (viewer) redirect(viewer.role === "MASTER" ? "/master" : "/dashboard");
  const params = await searchParams;
  const plan = parseSignupPlan(typeof params.plan === "string" ? params.plan : "");
  const promo = typeof params.promo === "string" ? params.promo : "";
  const checkout = typeof params.checkout === "string" ? params.checkout : "";
  const error = typeof params.error === "string" ? params.error : "";
  return (
    <main className="min-h-screen px-6 py-12">
      <div className="mx-auto w-full max-w-5xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/worqtra-logo-full.svg"
          alt="Worqtra"
          width={220}
          height={220}
          className="mx-auto mb-6 h-28 w-28 object-contain"
        />
        <h1 className="text-center font-serif text-4xl">Create a workspace</h1>
        <p className="mx-auto mb-8 mt-2 max-w-2xl text-center text-sm text-stone-600">
          Worqtra operates the platform. Your company gets its own isolated workspace for admins, managers, technicians, clients, jobs, estimates, and invoices.
        </p>
        {checkout === "cancel" ? <p className="mb-4 text-center text-sm text-stone-600">Checkout was canceled. You can pick a plan and try again.</p> : null}
        {checkout === "error" ? <p className="mb-4 text-center text-sm text-red-700">{error || "Checkout could not be completed."}</p> : null}
        <SignupForm
          initialPlan={plan}
          initialPromo={promo}
          stripeReady={{
            STARTER: stripeCheckoutReady("STARTER"),
            GROWTH: stripeCheckoutReady("GROWTH"),
            BUSINESS: stripeCheckoutReady("BUSINESS"),
          }}
        />
        <p className="mt-6 text-center">
          <Link href="/login" className="text-sm text-copper">
            Already have an account? Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
