import { redirect } from "next/navigation";
import { LEGAL_VERSIONS } from "@/lib/legal";
import { acceptLegalAction } from "@/server/legal-actions";
import { requireViewer } from "@/server/viewer";

export const metadata = { title: "Accept updated terms" };

export default async function AcceptLegalPage() {
  const viewer = await requireViewer();
  if (viewer.role !== "ADMIN") redirect("/dashboard");
  return (
    <main className="mx-auto max-w-lg px-6 py-16">
      <h1 className="font-serif text-4xl">Please review the updated terms</h1>
      <p className="mt-3 text-sm text-stone-600">
        Worqtra LLC updated the Terms of Service, Privacy Policy, or Data Processing Agreement. A company owner needs to accept version {LEGAL_VERSIONS.terms} before continuing.
      </p>
      <p className="mt-3 text-sm">
        <a className="text-copper" href="/terms">Terms</a>
        {" · "}
        <a className="text-copper" href="/privacy">Privacy</a>
        {" · "}
        <a className="text-copper" href="/data-processing">Data agreement</a>
      </p>
      <form action={acceptLegalAction} className="mt-6">
        <button className="rounded-full bg-copper px-4 py-2 text-sm text-white" type="submit">I agree</button>
      </form>
    </main>
  );
}
