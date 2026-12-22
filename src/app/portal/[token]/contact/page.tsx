import { notFound } from "next/navigation";
import { formatAddress } from "@/lib/format";
import { clientByPortalToken } from "@/server/portal";

export const metadata = { title: "Contact us" };

export default async function PortalContactPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const client = await clientByPortalToken(token);
  if (!client) notFound();
  const company = client.company;
  const address = formatAddress({
    line1: company.addressLine,
    city: company.city,
    state: company.state,
    postalCode: company.postalCode,
  });
  return (
    <div>
      <h1 className="font-serif text-3xl">Contact us</h1>
      <p className="mt-1 text-sm text-[#64748b]">Reach {company.name} with a question about your work.</p>
      <section className="mt-5 rounded-xl border border-[#e2e8f0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <p className="font-medium">{company.name}</p>
        {company.email ? (
          <a className="mt-3 block text-sm text-copper" href={`mailto:${company.email}`}>
            {company.email}
          </a>
        ) : null}
        {company.phone ? (
          <a className="mt-2 block text-sm text-copper" href={`tel:${company.phone}`}>
            {company.phone}
          </a>
        ) : null}
        {address ? <p className="mt-3 whitespace-pre-wrap text-sm text-[#64748b]">{address}</p> : null}
        {company.website ? <p className="mt-2 text-sm text-[#64748b]">{company.website}</p> : null}
      </section>
    </div>
  );
}
