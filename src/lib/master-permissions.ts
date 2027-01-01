export const MASTER_ABILITIES = [
  "companies",
  "supportMode",
  "vendors",
  "workOrders",
  "clientPricing",
  "promos",
  "revenue",
  "metrics",
  "manageTeam",
] as const;

export type MasterAbility = (typeof MASTER_ABILITIES)[number];

export type MasterPermissions = Record<MasterAbility, boolean>;

export const MASTER_ABILITY_LABELS: Record<MasterAbility, string> = {
  companies: "Companies & Billing",
  supportMode: "Support Mode",
  vendors: "Vendors & Approvals",
  workOrders: "Work Orders / Opportunities",
  clientPricing: "Work Order Client Pricing & Margin",
  promos: "Promo Codes",
  revenue: "Revenue & Accounting",
  metrics: "Metrics",
  manageTeam: "Master Team",
};

export const DEFAULT_MASTER_PERMISSIONS: MasterPermissions = {
  companies: true,
  supportMode: true,
  vendors: true,
  workOrders: true,
  clientPricing: true,
  promos: true,
  revenue: true,
  metrics: true,
  manageTeam: false,
};

export const ALL_MASTER_PERMISSIONS: MasterPermissions = {
  companies: true,
  supportMode: true,
  vendors: true,
  workOrders: true,
  clientPricing: true,
  promos: true,
  revenue: true,
  metrics: true,
  manageTeam: true,
};

export function parseMasterPermissions(value: unknown): MasterPermissions {
  const source = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const next = { ...DEFAULT_MASTER_PERMISSIONS };
  for (const ability of MASTER_ABILITIES) {
    if (typeof source[ability] === "boolean") next[ability] = source[ability];
  }
  return next;
}

export function resolveMasterPermissions(user: { isMasterOwner?: boolean | null; masterPermissions?: unknown }): MasterPermissions {
  if (user.isMasterOwner) return { ...ALL_MASTER_PERMISSIONS };
  return parseMasterPermissions(user.masterPermissions);
}

export function masterAbilityForPath(pathname: string): MasterAbility | null {
  if (pathname.startsWith("/master/team") || pathname.startsWith("/api/master/team")) return "manageTeam";
  if (pathname.startsWith("/master/metrics") || pathname.startsWith("/api/master/metrics")) return "metrics";
  if (pathname.startsWith("/master/revenue") || pathname.startsWith("/api/master/revenue")) return "revenue";
  if (pathname.startsWith("/master/payouts") || pathname.startsWith("/api/master/payouts")) return "revenue";
  if (pathname.startsWith("/master/promos")) return "promos";
  if (pathname.startsWith("/master/vendors") || pathname.startsWith("/api/master/vendors")) return "vendors";
  if (pathname.startsWith("/master/opportunities") || pathname.startsWith("/api/master/opportunities")) return "workOrders";
  if (pathname.startsWith("/master/support")) return "companies";
  if (pathname === "/master" || pathname.startsWith("/master/companies")) return "companies";
  if (pathname.startsWith("/api/master/")) return "companies";
  return null;
}

export function firstMasterPath(permissions: MasterPermissions) {
  if (permissions.companies) return "/master";
  if (permissions.vendors) return "/master/vendors";
  if (permissions.workOrders) return "/master/opportunities";
  if (permissions.promos) return "/master/promos";
  if (permissions.metrics) return "/master/metrics";
  if (permissions.revenue) return "/master/revenue";
  if (permissions.revenue) return "/master/payouts";
  if (permissions.manageTeam) return "/master/team";
  return "/account";
}
