"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6">
      <h1 className="font-serif text-4xl">Something went wrong</h1>
      <p className="mt-2 text-sm text-stone-600">The page could not be loaded. Try it again, and if it keeps failing, sign in once more.</p>
      <button className="mt-4 w-fit rounded-lg bg-copper px-4 py-2 text-sm text-white" onClick={() => reset()}>
        Try again
      </button>
    </main>
  );
}
