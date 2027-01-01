export type ClientPickerProperty = {
  id: string;
  label: string;
  line1: string;
  city: string;
  state?: string;
  postalCode?: string;
};

export type ClientPickerOption = {
  id: string;
  name: string;
  companyName?: string;
  email: string;
  phone: string;
  billingLine1?: string;
  billingCity?: string;
  billingState?: string;
  billingPostalCode?: string;
  properties: ClientPickerProperty[];
};

export function propertySummary(properties: ClientPickerProperty[]) {
  if (properties.length === 0) return "No property yet";
  if (properties.length === 1) return properties[0].line1;
  if (properties.length === 2) return "2 Properties";
  return "Multiple Properties";
}

export function clientMatchesQuery(client: ClientPickerOption, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const haystack = [
    client.name,
    client.companyName ?? "",
    client.email,
    client.phone,
    ...client.properties.flatMap((property) => [property.label, property.line1, property.city, property.state ?? "", property.postalCode ?? ""]),
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(needle);
}

export function toClientPickerOption(client: {
  id: string;
  name: string;
  companyName?: string | null;
  email: string;
  phone: string;
  billingLine1?: string;
  billingCity?: string;
  billingState?: string;
  billingPostalCode?: string;
  properties: { id: string; label: string; line1: string; city: string; state?: string; postalCode?: string }[];
}): ClientPickerOption {
  return {
    id: client.id,
    name: client.name,
    companyName: client.companyName ?? "",
    email: client.email,
    phone: client.phone,
    billingLine1: client.billingLine1,
    billingCity: client.billingCity,
    billingState: client.billingState,
    billingPostalCode: client.billingPostalCode,
    properties: client.properties.map((property) => ({
      id: property.id,
      label: property.label,
      line1: property.line1,
      city: property.city,
      state: property.state,
      postalCode: property.postalCode,
    })),
  };
}
