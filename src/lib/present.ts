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
  unit?: string | null;
  city: string;
  state: string;
  postalCode: string;
} | null) {
  if (!property) return [];
  return [
    property.label,
    ...formatAddress({ ...property, line2: property.unit || property.line2 }).split("\n").filter(Boolean),
  ];
}

export function clientLines(client: {
  name: string;
  email: string;
  phone: string;
  companyName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  useCompanyNameAsPrimary?: boolean | null;
  billingSameAsProperty?: boolean | null;
  billingLine1?: string | null;
  billingLine2?: string | null;
  billingCity?: string | null;
  billingState?: string | null;
  billingPostalCode?: string | null;
}) {
  const display = client.useCompanyNameAsPrimary && client.companyName ? client.companyName : client.name;
  const contact = [client.firstName, client.lastName].filter(Boolean).join(" ");
  const billing = formatAddress({
    line1: client.billingLine1,
    line2: client.billingLine2,
    city: client.billingCity,
    state: client.billingState,
    postalCode: client.billingPostalCode,
  })
    .split("\n")
    .filter(Boolean);
  return [
    display,
    contact && contact !== display ? contact : "",
    client.email,
    client.phone,
    ...(billing.length ? ["Billing address", ...billing] : []),
  ].filter(Boolean);
}
