export default function ForbiddenPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="max-w-md text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-copper">403 Forbidden</p>
        <h1 className="mt-2 font-serif text-4xl">Access denied</h1>
        <p className="mt-3 text-sm text-stone-600">This Master account does not have permission to open that page.</p>
      </div>
    </main>
  );
}
