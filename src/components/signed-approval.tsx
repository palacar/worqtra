import { formatWhen } from "@/lib/dates";

export function SignedApproval({
  name,
  signedAt,
  signatureData,
}: {
  name: string | null;
  signedAt: Date | null;
  signatureData: string | null;
}) {
  if (!name && !signedAt && !signatureData) return null;
  return (
    <section className="rounded-xl border border-[#e2e8f0] bg-white p-4">
      <h2 className="font-serif text-xl text-[#0f172a]">Signed approval</h2>
      <p className="mt-2 text-sm text-[#0f172a]">{name ?? "Client"}</p>
      {signedAt ? <p className="text-sm text-[#64748b]">Signed {formatWhen(signedAt, true)}</p> : null}
      {signatureData ? (
        // Signature is a stored PNG data URL from the client portal.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={signatureData} alt={`Signature of ${name ?? "client"}`} className="mt-3 h-20 w-auto rounded-md border border-[#e2e8f0] bg-white" />
      ) : (
        <p className="mt-2 text-sm text-[#64748b]">Approved without a drawn signature.</p>
      )}
    </section>
  );
}
