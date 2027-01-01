export type NavIcon =
  | "dashboard"
  | "pipeline"
  | "schedule"
  | "clients"
  | "requests"
  | "forms"
  | "pricebook"
  | "estimates"
  | "jobs"
  | "invoices"
  | "time"
  | "expenses"
  | "books"
  | "reports"
  | "team"
  | "settings"
  | "companies"
  | "promos"
  | "support"
  | "vendors"
  | "opportunities"
  | "revenue"
  | "payouts";

export type NavItem = { href: string; label: string; icon: NavIcon; primary?: boolean; badge?: number };

export function navFor(role: "MASTER" | "ADMIN" | "MANAGER" | "TECHNICIAN", lang: "en" | "es" = "en"): NavItem[] {
  if (role === "MASTER") {
    return [
      { href: "/master", label: "Companies", icon: "companies", primary: true },
      { href: "/master/promos", label: "Promo codes", icon: "promos", primary: true },
      { href: "/master/vendors", label: "Vendors", icon: "vendors", primary: true },
      { href: "/master/opportunities", label: "Work orders", icon: "opportunities" },
      { href: "/master/revenue", label: "Revenue", icon: "revenue", primary: true },
      { href: "/master/payouts", label: "Payouts", icon: "payouts", primary: true },
      { href: "/master/team", label: "Team", icon: "team" },
      { href: "/master/support", label: "Support", icon: "support", primary: true },
    ];
  }
  if (role === "TECHNICIAN") {
    const es = lang === "es";
    return [
      { href: "/dashboard", label: es ? "Hoy" : "Today", icon: "dashboard", primary: true },
      { href: "/schedule", label: es ? "Agenda" : "Schedule", icon: "schedule", primary: true },
      { href: "/jobs", label: es ? "Trabajos" : "Jobs", icon: "jobs", primary: true },
      { href: "/timesheets", label: es ? "Horas" : "Time", icon: "time", primary: true },
      { href: "/settings", label: es ? "Soporte" : "Support", icon: "settings" },
    ];
  }
  const items: NavItem[] = [
    { href: "/dashboard", label: "Dashboard", icon: "dashboard", primary: true },
    { href: "/pipeline", label: "Pipeline", icon: "pipeline", primary: true },
    { href: "/schedule", label: "Schedule", icon: "schedule", primary: true },
    { href: "/estimates", label: "Quotes", icon: "estimates", primary: true },
    { href: "/invoices", label: "Invoices", icon: "invoices" },
    { href: "/clients", label: "Clients", icon: "clients" },
    { href: "/requests", label: "Requests", icon: "requests" },
    { href: "/forms", label: "Forms", icon: "forms" },
    { href: "/pricing-guide", label: lang === "es" ? "Guía de precios" : "Pricing Guide", icon: "pricebook" },
    { href: "/jobs", label: "Jobs", icon: "jobs" },
    { href: "/opportunities", label: "Opportunities", icon: "opportunities" },
    { href: "/timesheets", label: "Timesheets", icon: "time" },
    { href: "/expenses", label: "Expenses", icon: "expenses" },
    { href: "/bookkeeping", label: "Books", icon: "books" },
    { href: "/reports", label: "Reports", icon: "reports" },
  ];
  if (role === "ADMIN" || role === "MANAGER") {
    items.push({ href: "/settings", label: "Settings", icon: "settings" });
  }
  if (role === "ADMIN") {
    items.push({ href: "/team", label: "Team", icon: "team" });
  }
  return items;
}
