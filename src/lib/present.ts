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
  return formatAddress({ ...property, line2: property.unit || property.line2 }).split("\n").filter(Boolean);
}

export function recipientName(client: {
  name: string;
  companyName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
}) {
  const company = client.companyName?.trim();
  if (company) return company;
  const person = [client.firstName, client.lastName].map((part) => part?.trim()).filter(Boolean).join(" ");
  return person || client.name;
}

export function recipientBlock(
  client: {
    name: string;
    companyName?: string | null;
    firstName?: string | null;
    lastName?: string | null;
    billingSameAsProperty?: boolean | null;
    billingLine1?: string | null;
    billingLine2?: string | null;
    billingCity?: string | null;
    billingState?: string | null;
    billingPostalCode?: string | null;
  },
  property: {
    line1: string;
    line2: string;
    unit?: string | null;
    city: string;
    state: string;
    postalCode: string;
  } | null,
) {
  const billingLines = formatAddress({
    line1: client.billingLine1,
    line2: client.billingLine2,
    city: client.billingCity,
    state: client.billingState,
    postalCode: client.billingPostalCode,
  })
    .split("\n")
    .filter(Boolean);
  const serviceLines = propertyLines(property ? { ...property, label: "" } : null);
  const sameAddress = billingLines.join("|").toLowerCase() === serviceLines.join("|").toLowerCase();
  const separateBilling = billingLines.length > 0 && !client.billingSameAsProperty && !sameAddress;
  return {
    recipientName: recipientName(client),
    billingLines: separateBilling ? billingLines : [],
    serviceLines,
  };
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
