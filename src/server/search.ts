import { prisma } from "@/lib/db";
import { money } from "@/lib/format";
import { accessRole, assertCompany, type Viewer } from "@/lib/guards";
import { can } from "@/lib/permissions";
import { normalizeQuery, recordMatches } from "@/lib/search-match";
import { technicianSeesJob } from "@/server/scope";

export type SearchHit = {
  id: string;
  href: string;
  title: string;
  subtitle: string;
};

export type SearchGroup = {
  key: string;
  label: string;
  items: SearchHit[];
};

const LIMIT = 6;

function addressOf(property: { line1: string; line2: string; city: string; state: string; postalCode: string } | null | undefined) {
  if (!property) return "";
  return [property.line1, property.line2, property.city, property.state, property.postalCode].filter(Boolean).join(" ");
}

function contains(query: string) {
  return { contains: query, mode: "insensitive" as const };
}

export async function searchWorkspace(viewer: Viewer, rawQuery: string): Promise<{ groups: SearchGroup[] }> {
  const query = normalizeQuery(rawQuery);
  if (query.length < 2 && !/^\d+$/.test(query)) return { groups: [] };
  if (viewer.role === "MASTER" || !viewer.companyId) return { groups: await searchCompanies(viewer, query) };

  const companyId = assertCompany(viewer);
  const groups: SearchGroup[] = [];

  if (can(accessRole(viewer), "clients.manage") || viewer.role === "TECHNICIAN") {
    const clients = await searchClients(viewer, companyId, query);
    if (clients.length) groups.push({ key: "clients", label: "Clients & properties", items: clients });
  }
  if (can(accessRole(viewer), "pipeline.view") || viewer.role === "TECHNICIAN") {
    const requests = await searchRequests(companyId, query, viewer);
    if (requests.length) groups.push({ key: "requests", label: "Requests", items: requests });
  }
  if (can(accessRole(viewer), "estimates.view")) {
    const estimates = await searchEstimates(companyId, query);
    if (estimates.length) groups.push({ key: "estimates", label: "Estimates", items: estimates });
  }
  if (can(accessRole(viewer), "jobs.view")) {
    const jobs = await searchJobs(viewer, companyId, query);
    if (jobs.length) groups.push({ key: "jobs", label: "Jobs", items: jobs });
  }
  if (can(accessRole(viewer), "invoices.view")) {
    const invoices = await searchInvoices(companyId, query);
    if (invoices.length) groups.push({ key: "invoices", label: "Invoices", items: invoices });
  }
  const pages = searchPages(viewer, query);
  if (pages.length) groups.push({ key: "pages", label: "Pages", items: pages });
  return { groups };
}

function searchPages(viewer: Viewer, query: string): SearchHit[] {
  const role = accessRole(viewer);
  const pages: { href: string; title: string; subtitle: string; permission?: Parameters<typeof can>[1] }[] = [
    { href: "/settings", title: "Settings", subtitle: "Configuración · Company settings" },
    { href: "/settings/forms", title: "Forms", subtitle: "Formularios · Settings", permission: "forms.manage" },
    { href: "/settings/team", title: "Team", subtitle: "Equipo · Settings", permission: "team.manage" },
    { href: "/pricing-guide", title: "Pricing Guide", subtitle: "Guía de precios", permission: "pricebook.manage" },
  ];
  return pages
    .filter((page) => !page.permission || can(role, page.permission))
    .filter((page) => `${page.title} ${page.subtitle}`.toLowerCase().includes(query.toLowerCase()))
    .map((page) => ({ id: page.href, href: page.href, title: page.title, subtitle: page.subtitle }));
}

async function searchCompanies(viewer: Viewer, query: string): Promise<SearchGroup[]> {
  if (viewer.role !== "MASTER") return [];
  const { hasMasterAbility } = await import("@/lib/guards");
  if (!hasMasterAbility(viewer, "companies")) return [];
  const companies = await prisma.company.findMany({
    where: {
      OR: [{ name: contains(query) }, { email: contains(query) }, { city: contains(query) }],
    },
    orderBy: { name: "asc" },
    take: LIMIT,
  });
  if (!companies.length) return [];
  return [
    {
      key: "companies",
      label: "Companies",
      items: companies.map((company) => ({
        id: company.id,
        href: `/master/companies/${company.id}`,
        title: company.name,
        subtitle: [company.plan, company.subscriptionStatus, company.city].filter(Boolean).join(" · "),
      })),
    },
  ];
}

async function technicianJobScope(viewer: Viewer, companyId: string) {
  if (viewer.role !== "TECHNICIAN") return null;
  const jobs = await prisma.job.findMany({
    where: { companyId },
    select: {
      id: true,
      clientId: true,
      assignedTechnicianId: true,
      visits: { select: { technicianId: true } },
      timeEntries: { select: { userId: true } },
    },
  });
  const visible = jobs.filter((job) => technicianSeesJob(job, viewer.userId));
  const jobByClient = new Map<string, string>();
  for (const job of visible) {
    if (!jobByClient.has(job.clientId)) jobByClient.set(job.clientId, job.id);
  }
  return {
    jobIds: visible.map((job) => job.id),
    clientIds: [...new Set(visible.map((job) => job.clientId))],
    jobByClient,
  };
}

async function searchClients(viewer: Viewer, companyId: string, query: string): Promise<SearchHit[]> {
  const scope = await technicianJobScope(viewer, companyId);
  if (scope && scope.clientIds.length === 0) return [];
  const clients = await prisma.client.findMany({
    where: {
      companyId,
      ...(scope ? { id: { in: scope.clientIds } } : {}),
      OR: [
        { name: contains(query) },
        { email: contains(query) },
        { phone: contains(query) },
        {
          properties: {
            some: {
              OR: [
                { line1: contains(query) },
                { line2: contains(query) },
                { city: contains(query) },
                { state: contains(query) },
                { postalCode: contains(query) },
                { label: contains(query) },
              ],
            },
          },
        },
      ],
    },
    include: { properties: { orderBy: { createdAt: "asc" } } },
    orderBy: { name: "asc" },
    take: 24,
  });
  const needle = query.toLowerCase();
  return clients
    .filter((client) => {
      if (client.name.toLowerCase().includes(needle) || client.phone.toLowerCase().includes(needle)) return true;
      if (client.properties.some((property) => addressOf(property).toLowerCase().includes(needle) || property.label.toLowerCase().includes(needle))) return true;
      const local = client.email.split("@")[0] ?? "";
      if (needle.includes("@")) return client.email.toLowerCase().includes(needle);
      return local.includes(needle);
    })
    .slice(0, LIMIT)
    .map((client) => ({
    id: client.id,
    href: viewer.role === "TECHNICIAN" ? `/jobs/${scope?.jobByClient.get(client.id) ?? ""}` : `/clients/${client.id}`,
    title: client.name,
    subtitle: [client.email, client.phone, addressOf(client.properties[0])].filter(Boolean).join(" · "),
  }));
}

async function searchRequests(companyId: string, query: string, viewer: Viewer): Promise<SearchHit[]> {
  const requests = await prisma.request.findMany({
    where: {
      companyId,
      OR: [
        { number: contains(query) },
        { title: contains(query) },
        { description: contains(query) },
        { client: { name: contains(query) } },
        { property: { line1: contains(query) } },
        { property: { city: contains(query) } },
        { property: { postalCode: contains(query) } },
      ],
    },
    include: { client: true, property: true, visits: { select: { technicianId: true, status: true } } },
    orderBy: { createdAt: "desc" },
    take: viewer.role === "TECHNICIAN" ? 40 : LIMIT,
  });
  const visible =
    viewer.role === "TECHNICIAN"
      ? requests.filter((request) => request.visits?.some((visit) => visit.technicianId === viewer.userId && visit.status !== "CANCELED"))
      : requests;
  return visible.slice(0, LIMIT).map((request) => ({
    id: request.id,
    href: `/requests/${request.id}`,
    title: request.title,
    subtitle: [request.client.name, addressOf(request.property)].filter(Boolean).join(" · "),
  }));
}

async function searchEstimates(companyId: string, query: string): Promise<SearchHit[]> {
  const estimates = await prisma.estimate.findMany({
    where: { companyId },
    include: { client: true },
    orderBy: { createdAt: "desc" },
  });
  return estimates
    .filter((estimate) =>
      recordMatches(`${estimate.number} ${estimate.title} ${estimate.client.name}`, query, estimate.totalCents),
    )
    .slice(0, LIMIT)
    .map((estimate) => ({
      id: estimate.id,
      href: `/estimates/${estimate.id}`,
      title: `${estimate.number} · ${estimate.title}`,
      subtitle: `${estimate.client.name} · ${money(estimate.totalCents)}`,
    }));
}

async function searchJobs(viewer: Viewer, companyId: string, query: string): Promise<SearchHit[]> {
  const jobs = await prisma.job.findMany({
    where: { companyId },
    include: {
      client: true,
      property: true,
      estimate: { select: { totalCents: true } },
      invoices: { select: { totalCents: true } },
      visits: { select: { technicianId: true } },
      timeEntries: { select: { userId: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return jobs
    .filter((job) => viewer.role !== "TECHNICIAN" || technicianSeesJob(job, viewer.userId))
    .filter((job) => {
      const amount = viewer.role === "TECHNICIAN" ? null : (job.estimate?.totalCents ?? job.invoices[0]?.totalCents ?? null);
      return recordMatches(
        `${job.number} ${job.title} ${job.client.name} ${addressOf(job.property)}`,
        query,
        amount,
      );
    })
    .slice(0, LIMIT)
    .map((job) => ({
      id: job.id,
      href: `/jobs/${job.id}`,
      title: `${job.number} · ${job.title}`,
      subtitle: [job.client.name, addressOf(job.property)].filter(Boolean).join(" · "),
    }));
}

async function searchInvoices(companyId: string, query: string): Promise<SearchHit[]> {
  const invoices = await prisma.invoice.findMany({
    where: { companyId },
    include: { client: true },
    orderBy: { createdAt: "desc" },
  });
  return invoices
    .filter((invoice) => recordMatches(`${invoice.number} ${invoice.title} ${invoice.client.name}`, query, invoice.totalCents))
    .slice(0, LIMIT)
    .map((invoice) => ({
      id: invoice.id,
      href: `/invoices/${invoice.id}`,
      title: `${invoice.number} · ${invoice.title}`,
      subtitle: `${invoice.client.name} · ${money(invoice.totalCents)}`,
    }));
}