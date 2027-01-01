export type RoleName = "MASTER" | "ADMIN" | "MANAGER" | "TECHNICIAN";

export const PERMISSIONS = [
  "pipeline.view",
  "pipeline.write",
  "clients.manage",
  "estimates.view",
  "estimates.write",
  "invoices.view",
  "invoices.write",
  "jobs.view",
  "jobs.write",
  "schedule.view",
  "schedule.manage",
  "time.view",
  "time.approve",
  "expenses.view",
  "expenses.approve",
  "books.view",
  "reports.view",
  "team.manage",
  "company.settings",
  "company.logo",
  "company.emailTemplates",
  "tenants.manage",
  "opportunities.manage",
  "forms.manage",
  "pricebook.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const TECH: Permission[] = ["jobs.view", "schedule.view", "time.view"];

const MANAGER: Permission[] = [
  "pipeline.view",
  "pipeline.write",
  "clients.manage",
  "estimates.view",
  "estimates.write",
  "invoices.view",
  "invoices.write",
  "jobs.view",
  "jobs.write",
  "schedule.view",
  "schedule.manage",
  "time.view",
  "time.approve",
  "expenses.view",
  "expenses.approve",
  "books.view",
  "reports.view",
  "company.logo",
  "company.emailTemplates",
  "opportunities.manage",
  "forms.manage",
  "pricebook.manage",
];

const ADMIN: Permission[] = [...MANAGER, "team.manage", "company.settings"];

const MASTER: Permission[] = ["tenants.manage"];

const MATRIX: Record<RoleName, Set<Permission>> = {
  TECHNICIAN: new Set(TECH),
  MANAGER: new Set(MANAGER),
  ADMIN: new Set(ADMIN),
  MASTER: new Set(MASTER),
};

export function can(role: RoleName, permission: Permission) {
  return MATRIX[role].has(permission);
}

export function technicianForbiddenPath(pathname: string) {
  if (/^\/requests\/(?!new$)[^/]+$/.test(pathname)) return false;
  if (pathname === "/jobs/new" || pathname.startsWith("/jobs/new/")) return true;
  const blocked = ["/pipeline", "/clients", "/estimates", "/invoices", "/requests", "/bookkeeping", "/reports", "/team", "/expenses", "/opportunities", "/forms", "/settings/forms", "/settings/team", "/pricebook", "/pricing-guide"];
  const blockedApi = ["/api/estimates", "/api/invoices", "/api/reports", "/api/expenses", "/api/opportunities", "/api/vendor", "/api/settings", "/api/clients", "/api/forms", "/api/pricebook"];
  return blocked.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)) || blockedApi.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function permissionForPath(pathname: string): Permission | null {
  if (pathname.startsWith("/master")) return "tenants.manage";
  if (pathname.startsWith("/team") || pathname.startsWith("/settings/team")) return "team.manage";
  if (pathname.startsWith("/forms") || pathname.startsWith("/settings/forms")) return "forms.manage";
  if (pathname.startsWith("/settings")) return null;
  if (pathname.startsWith("/reports")) return "reports.view";
  if (pathname.startsWith("/bookkeeping")) return "books.view";
  if (pathname.startsWith("/pipeline")) return "pipeline.view";
  if (pathname.startsWith("/clients")) return "clients.manage";
  if (pathname.startsWith("/estimates")) return "estimates.view";
  if (pathname.startsWith("/invoices")) return "invoices.view";
  if (pathname === "/requests" || pathname.startsWith("/requests/new")) return "pipeline.view";
  if (pathname.startsWith("/requests/")) return null;
  if (pathname === "/jobs/new") return "jobs.write";
  if (pathname.startsWith("/jobs")) return "jobs.view";
  if (pathname.startsWith("/schedule")) return "schedule.view";
  if (pathname.startsWith("/timesheets")) return "time.view";
  if (pathname.startsWith("/expenses")) return "expenses.view";
  if (pathname.startsWith("/opportunities")) return "opportunities.manage";
  if (pathname.startsWith("/pricebook") || pathname.startsWith("/pricing-guide")) return "pricebook.manage";
  return null;
}

export const ROLE_LABEL: Record<RoleName, string> = {
  MASTER: "Master admin",
  ADMIN: "Admin",
  MANAGER: "Manager",
  TECHNICIAN: "Technician",
};
