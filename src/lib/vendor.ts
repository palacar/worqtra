export const STANDARD_TRADES = [
  "Plumbing",
  "Electrical",
  "HVAC",
  "Painting",
  "Drywall",
  "Flooring",
  "Roofing",
  "Carpentry",
  "General Maintenance",
  "Appliance Repair",
  "Landscaping",
  "Cleaning & Turns",
  "Handyman",
  "Remodeling",
] as const;

export const US_STATES = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI", "IA", "ID", "IL", "IN", "KS", "KY", "LA", "MA", "MD", "ME", "MI", "MN", "MO", "MS", "MT", "NC", "ND", "NE", "NH", "NJ", "NM", "NV", "NY", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VA", "VT", "WA", "WI", "WV", "WY",
] as const;

const STATE_NAMES: Record<string, string> = {
  ALABAMA: "AL", ALASKA: "AK", ARIZONA: "AZ", ARKANSAS: "AR", CALIFORNIA: "CA", COLORADO: "CO", CONNECTICUT: "CT", DELAWARE: "DE", "DISTRICT OF COLUMBIA": "DC", FLORIDA: "FL", GEORGIA: "GA", HAWAII: "HI", IOWA: "IA", IDAHO: "ID", ILLINOIS: "IL", INDIANA: "IN", KANSAS: "KS", KENTUCKY: "KY", LOUISIANA: "LA", MASSACHUSETTS: "MA", MARYLAND: "MD", MAINE: "ME", MICHIGAN: "MI", MINNESOTA: "MN", MISSOURI: "MO", MISSISSIPPI: "MS", MONTANA: "MT", "NORTH CAROLINA": "NC", "NORTH DAKOTA": "ND", NEBRASKA: "NE", "NEW HAMPSHIRE": "NH", "NEW JERSEY": "NJ", "NEW MEXICO": "NM", NEVADA: "NV", "NEW YORK": "NY", OHIO: "OH", OKLAHOMA: "OK", OREGON: "OR", PENNSYLVANIA: "PA", "RHODE ISLAND": "RI", "SOUTH CAROLINA": "SC", "SOUTH DAKOTA": "SD", TENNESSEE: "TN", TEXAS: "TX", UTAH: "UT", VIRGINIA: "VA", VERMONT: "VT", WASHINGTON: "WA", WISCONSIN: "WI", "WEST VIRGINIA": "WV", WYOMING: "WY",
};

export function normalizeState(value: string) {
  const trimmed = value.trim().toUpperCase();
  if ((US_STATES as readonly string[]).includes(trimmed)) return trimmed;
  return STATE_NAMES[trimmed] ?? "";
}

export function normalizeCity(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

export function normalizeTrade(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

export function uniqueNormalized(values: string[], normalize: (value: string) => string) {
  const seen = new Set<string>();
  const next: string[] = [];
  for (const value of values) {
    const item = normalize(value);
    if (!item) continue;
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    next.push(item);
  }
  return next;
}

export function insuranceExpired(coiExpiresAt: Date | string | null | undefined, now = new Date()) {
  if (!coiExpiresAt) return false;
  return new Date(coiExpiresAt).getTime() < now.getTime();
}

export function vendorDisplayStatus(company: {
  vendorStatus: string;
  coiExpiresAt?: Date | string | null;
}) {
  if (company.vendorStatus === "APPROVED" && insuranceExpired(company.coiExpiresAt)) return "INSURANCE_EXPIRED";
  return company.vendorStatus;
}

export function vendorStatusLabel(status: string) {
  if (status === "NOT_ENROLLED") return "Not enrolled";
  if (status === "PENDING_REVIEW") return "Pending review";
  if (status === "APPROVED") return "Approved";
  if (status === "REJECTED") return "Rejected";
  if (status === "SUSPENDED") return "Suspended";
  if (status === "INSURANCE_EXPIRED") return "Insurance expired";
  return status;
}

export function vendorEligible(company: {
  workNetworkOptIn: boolean;
  vendorStatus: string;
  coiExpiresAt?: Date | string | null;
  status?: string;
}) {
  return (
    company.workNetworkOptIn &&
    company.vendorStatus === "APPROVED" &&
    !insuranceExpired(company.coiExpiresAt) &&
    company.status !== "SUSPENDED"
  );
}
