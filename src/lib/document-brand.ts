export const DOC_CHARCOAL = "#3a3a3a";

export function companyHeaderLines(company: {
  addressLine?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
}) {
  const cityLine = [company.city, company.state].filter(Boolean).join(", ");
  const cityZip = [cityLine, company.postalCode].filter(Boolean).join(" ");
  const address = [company.addressLine?.trim(), cityZip].filter(Boolean).join(" | ");
  const contact = [company.phone, company.email, company.website].map((value) => value?.trim()).filter(Boolean).join(" | ");
  return { address, contact };
}

export function isOptionalLine(name: string, details?: string | null) {
  return /\(optional\)/i.test(`${name} ${details ?? ""}`);
}

export function descriptionBlocks(text: string) {
  return text.replace(/\r\n/g, "\n").split("\n").map((line) => {
    const heading = line.trim().match(/^\*\*\*(.+)\*\*\*$/);
    return heading ? { text: heading[1], heading: true } : { text: line, heading: false };
  });
}
