import { prisma } from "@/lib/db";
import { accessRole, assertCompany, assertMasterAbility, AuthError, hasMasterAbility, type Viewer } from "@/lib/guards";
import { saveUpload } from "@/lib/storage";
import {
  insuranceExpired,
  normalizeCity,
  normalizeState,
  normalizeTrade,
  uniqueNormalized,
  vendorDisplayStatus,
  vendorEligible,
} from "@/lib/vendor";
import type { Plan, VendorStatus } from "@prisma/client";

const DOC_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];

function assertOffice(viewer: Viewer) {
  const role = accessRole(viewer);
  if (role !== "ADMIN" && role !== "MANAGER") throw new AuthError("Only admins and managers can manage the work network.");
  return assertCompany(viewer);
}

function assertMaster(viewer: Viewer) {
  assertMasterAbility(viewer, "vendors");
}

export function nextVendorStatus(company: {
  workNetworkOptIn: boolean;
  vendorStatus: VendorStatus;
  w9FilePath: string | null;
  coiFilePath: string | null;
  coiExpiresAt: Date | null;
}) {
  if (!company.workNetworkOptIn) return company.vendorStatus === "APPROVED" ? "APPROVED" : company.vendorStatus === "SUSPENDED" ? "SUSPENDED" : "NOT_ENROLLED";
  if (!company.w9FilePath || !company.coiFilePath) return company.vendorStatus === "APPROVED" ? "APPROVED" : "NOT_ENROLLED";
  if (company.vendorStatus === "APPROVED") return "APPROVED";
  if (company.vendorStatus === "SUSPENDED") return "SUSPENDED";
  if (company.vendorStatus === "REJECTED") return "PENDING_REVIEW";
  return "PENDING_REVIEW";
}

export async function getVendorProfile(viewer: Viewer) {
  const companyId = assertOffice(viewer);
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new AuthError("Company not found.");
  return {
    ...company,
    displayStatus: vendorDisplayStatus(company),
    insuranceExpired: insuranceExpired(company.coiExpiresAt),
  };
}

export async function saveVendorProfile(
  viewer: Viewer,
  input: { workNetworkOptIn: boolean; trades: string[]; states: string[]; cities: string[]; coiExpiresAt?: string | null },
) {
  const companyId = assertOffice(viewer);
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new AuthError("Company not found.");
  const coiExpiresAt = input.coiExpiresAt ? new Date(input.coiExpiresAt) : company.coiExpiresAt;
  if (input.coiExpiresAt && Number.isNaN(coiExpiresAt?.getTime())) throw new AuthError("Enter a valid insurance expiration date.");
  const next = {
    workNetworkOptIn: input.workNetworkOptIn,
    vendorTrades: uniqueNormalized(input.trades, normalizeTrade),
    vendorStates: uniqueNormalized(input.states, normalizeState),
    vendorCities: uniqueNormalized(input.cities, normalizeCity),
    coiExpiresAt,
    w9FilePath: company.w9FilePath,
    coiFilePath: company.coiFilePath,
    vendorStatus: company.vendorStatus,
  };
  const vendorStatus = nextVendorStatus({ ...next, vendorStatus: company.vendorStatus });
  return prisma.company.update({
    where: { id: companyId },
    data: {
      workNetworkOptIn: next.workNetworkOptIn,
      vendorTrades: next.vendorTrades,
      vendorStates: next.vendorStates,
      vendorCities: next.vendorCities,
      coiExpiresAt,
      vendorStatus,
      vendorReviewNote: vendorStatus === "PENDING_REVIEW" ? null : company.vendorReviewNote,
    },
  });
}

export async function uploadVendorDocument(viewer: Viewer, kind: "w9" | "coi", file: File, coiExpiresAt?: string | null) {
  const companyId = assertOffice(viewer);
  const key = await saveUpload(companyId, file, { prefix: kind, maxBytes: 8_000_000, allowed: DOC_TYPES });
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new AuthError("Company not found.");
  const expires = kind === "coi" && coiExpiresAt ? new Date(coiExpiresAt) : company.coiExpiresAt;
  if (kind === "coi" && coiExpiresAt && Number.isNaN(expires?.getTime())) throw new AuthError("Enter a valid insurance expiration date.");
  const updated = {
    ...company,
    w9FilePath: kind === "w9" ? key : company.w9FilePath,
    coiFilePath: kind === "coi" ? key : company.coiFilePath,
    coiExpiresAt: expires,
  };
  return prisma.company.update({
    where: { id: companyId },
    data: {
      ...(kind === "w9"
        ? { w9FilePath: key, w9FileName: file.name, w9UploadedAt: new Date() }
        : { coiFilePath: key, coiFileName: file.name, coiUploadedAt: new Date(), coiExpiresAt: expires }),
      vendorStatus: nextVendorStatus(updated),
    },
  });
}

export async function vendorDocumentForViewer(viewer: Viewer, companyId: string, kind: "w9" | "coi") {
  if (viewer.role === "TECHNICIAN") throw new AuthError("Your role cannot do that.");
  if (viewer.role === "MASTER") assertMasterAbility(viewer, "vendors");
  if (viewer.role !== "MASTER" && viewer.companyId !== companyId) throw new AuthError("You do not have access to that.");
  if (viewer.role !== "MASTER") assertOffice(viewer);
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new AuthError("Company not found.");
  const path = kind === "w9" ? company.w9FilePath : company.coiFilePath;
  const name = kind === "w9" ? company.w9FileName : company.coiFileName;
  if (!path) throw new AuthError("That document has not been uploaded.");
  return { path, name: name || `${kind}.pdf` };
}

export async function listVendors(
  viewer: Viewer,
  filters: { status?: string; state?: string; city?: string; trade?: string; plan?: string; q?: string } = {},
) {
  assertMaster(viewer);
  const companies = await prisma.company.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      plan: true,
      email: true,
      workNetworkOptIn: true,
      vendorStatus: true,
      vendorReviewNote: true,
      vendorTrades: true,
      vendorStates: true,
      vendorCities: true,
      w9FilePath: true,
      w9FileName: true,
      coiFilePath: true,
      coiFileName: true,
      coiExpiresAt: true,
      vendorApprovedAt: true,
      status: true,
    },
  });
  return companies
    .map((company) => ({ ...company, displayStatus: vendorDisplayStatus(company), eligible: vendorEligible(company) }))
    .filter((company) => {
      if (filters.status && filters.status !== "ALL" && company.displayStatus !== filters.status) return false;
      if (filters.state && !company.vendorStates.includes(normalizeState(filters.state))) return false;
      if (filters.city && !company.vendorCities.some((city) => city.toLowerCase() === filters.city!.trim().toLowerCase())) return false;
      if (filters.trade && !company.vendorTrades.some((trade) => trade.toLowerCase() === filters.trade!.trim().toLowerCase())) return false;
      if (filters.plan && company.plan !== filters.plan) return false;
      if (filters.q && !company.name.toLowerCase().includes(filters.q.trim().toLowerCase())) return false;
      return company.workNetworkOptIn || company.vendorStatus !== "NOT_ENROLLED" || Boolean(filters.status);
    });
}

export async function reviewVendor(
  viewer: Viewer,
  companyId: string,
  input: { action: "APPROVE" | "REJECT" | "SUSPEND"; note?: string; trades?: string[]; states?: string[]; cities?: string[] },
) {
  assertMaster(viewer);
  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new AuthError("Company not found.");
  const vendorStatus: VendorStatus = input.action === "APPROVE" ? "APPROVED" : input.action === "REJECT" ? "REJECTED" : "SUSPENDED";
  return prisma.company.update({
    where: { id: companyId },
    data: {
      vendorStatus,
      vendorReviewNote: input.note?.trim() || null,
      vendorApprovedAt: vendorStatus === "APPROVED" ? new Date() : company.vendorApprovedAt,
      ...(input.trades ? { vendorTrades: uniqueNormalized(input.trades, normalizeTrade) } : {}),
      ...(input.states ? { vendorStates: uniqueNormalized(input.states, normalizeState) } : {}),
      ...(input.cities ? { vendorCities: uniqueNormalized(input.cities, normalizeCity) } : {}),
    },
  });
}

export async function updateVendorCoverage(
  viewer: Viewer,
  companyId: string,
  input: { trades: string[]; states: string[]; cities: string[] },
) {
  assertMaster(viewer);
  return prisma.company.update({
    where: { id: companyId },
    data: {
      vendorTrades: uniqueNormalized(input.trades, normalizeTrade),
      vendorStates: uniqueNormalized(input.states, normalizeState),
      vendorCities: uniqueNormalized(input.cities, normalizeCity),
    },
  });
}

export async function listSelectableCompanies(viewer: Viewer) {
  if (viewer.role !== "MASTER" || viewer.supportMode) throw new AuthError("Only the platform master can do that.");
  if (!hasMasterAbility(viewer, "workOrders") && !hasMasterAbility(viewer, "vendors")) {
    assertMasterAbility(viewer, "workOrders");
  }
  const companies = await prisma.company.findMany({ orderBy: { name: "asc" } });
  return companies
    .map((company) => ({
      id: company.id,
      name: company.name,
      plan: company.plan,
      vendorStatus: company.vendorStatus,
      displayStatus: vendorDisplayStatus(company),
      vendorTrades: company.vendorTrades,
      vendorCities: company.vendorCities,
      vendorStates: company.vendorStates,
      city: company.city,
      state: company.state,
    }))
    .sort((a, b) => {
      const aApproved = a.displayStatus === "APPROVED" ? 0 : 1;
      const bApproved = b.displayStatus === "APPROVED" ? 0 : 1;
      if (aApproved !== bApproved) return aApproved - bApproved;
      return a.name.localeCompare(b.name);
    });
}

export async function eligibleVendors(
  viewer: Viewer,
  filters: { state?: string; city?: string; trades?: string[]; plan?: Plan | "" } = {},
) {
  if (viewer.role !== "MASTER" || viewer.supportMode) throw new AuthError("Only the platform master can do that.");
  if (!hasMasterAbility(viewer, "workOrders") && !hasMasterAbility(viewer, "vendors")) {
    assertMasterAbility(viewer, "workOrders");
  }
  const companies = await prisma.company.findMany({
    where: { workNetworkOptIn: true, vendorStatus: "APPROVED", status: "ACTIVE" },
    orderBy: { name: "asc" },
  });
  return companies.filter((company) => {
    if (!vendorEligible(company)) return false;
    if (filters.state && !company.vendorStates.includes(normalizeState(filters.state))) return false;
    if (filters.city && !company.vendorCities.some((city) => city.toLowerCase() === filters.city!.trim().toLowerCase())) return false;
    if (filters.trades?.length && !filters.trades.some((trade) => company.vendorTrades.some((item) => item.toLowerCase() === trade.trim().toLowerCase()))) {
      return false;
    }
    if (filters.plan && company.plan !== filters.plan) return false;
    return true;
  });
}
