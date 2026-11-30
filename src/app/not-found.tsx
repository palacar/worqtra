import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6">
      <p className="text-xs uppercase tracking-[0.16em] text-copper">Fieldline</p>
      <h1 className="font-serif text-4xl">That page is not here</h1>
      <p className="mt-2 text-sm text-stone-600">The link may have expired, or it belongs to another company.</p>
      <Link href="/dashboard" className="mt-4 text-sm text-copper">
        Back to the workspace
      </Link>
    </main>
  );
}
