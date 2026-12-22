import { formatAddress } from "@/lib/format";

export function portalAddress(
  property: { line1: string; line2: string; city: string; state: string; postalCode: string } | null | undefined,
) {
  if (!property) return "No property on file";
  return formatAddress(property).replaceAll("\n", ", ");
}
