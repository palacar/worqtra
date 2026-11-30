import { formatAddress } from "@/lib/format";

export function companyLines(company: {
  addressLine: string;
  city: string;
  state: string;
  postalCode: string;
  phone: string;
  email: string;
  website: string;
}) {
  const street = formatAddress({
    line1: company.addressLine,
    city: company.city,
    state: company.state,
    postalCode: company.postalCode,
  });
  return [...street.split("\n").filter(Boolean), company.phone, company.email, company.website].filter(Boolean);
}

export function propertyLines(property: {
  label: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
} | null) {
  if (!property) return [];
  return [
    property.label,
    ...formatAddress(property).split("\n").filter(Boolean),
  ];
}

export function clientLines(client: { name: string; email: string; phone: string }) {
  return [client.name, client.email, client.phone].filter(Boolean);
}
