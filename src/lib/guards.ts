import { can, type Permission, type RoleName } from "@/lib/permissions";
import { DEFAULT_MASTER_PERMISSIONS, type MasterAbility, type MasterPermissions } from "@/lib/master-permissions";

export type Viewer = {
  userId: string;
  email: string;
  name: string;
  role: RoleName;
  companyId: string | null;
  supportMode?: boolean;
  preferredLanguage?: "en" | "es";
  isMasterOwner?: boolean;
  masterPermissions?: MasterPermissions;
  canEditTimesheets?: boolean;
  canDeleteClients?: boolean;
};

export function canDeleteClients(viewer: Viewer) {
  const role = accessRole(viewer);
  if (role === "ADMIN") return true;
  if (role === "MANAGER") return Boolean(viewer.canDeleteClients);
  return false;
}

export function canEditTimesheets(viewer: Viewer) {
  const role = accessRole(viewer);
  if (role === "ADMIN") return true;
  if (role === "MANAGER") return Boolean(viewer.canEditTimesheets);
  return false;
}

export class AuthError extends Error {
  constructor(message = "You do not have access to that.") {
    super(message);
    this.name = "AuthError";
  }
}

export class ForbiddenError extends AuthError {
  status = 403;
  constructor(message = "Forbidden") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export function hasMasterAbility(viewer: Viewer, ability: MasterAbility) {
  if (viewer.role !== "MASTER") return false;
  if (viewer.supportMode && ability !== "supportMode") return false;
  if (viewer.isMasterOwner) return true;
  const permissions = viewer.masterPermissions ?? DEFAULT_MASTER_PERMISSIONS;
  return Boolean(permissions[ability]);
}

export function assertMasterAbility(viewer: Viewer, ability: MasterAbility) {
  if (viewer.role !== "MASTER") throw new AuthError("Only the platform master can do that.");
  if (viewer.supportMode) throw new AuthError("Only the platform master can do that.");
  if (!hasMasterAbility(viewer, ability)) throw new ForbiddenError("Forbidden");
}

export function accessRole(viewer: Viewer): RoleName {
  return viewer.supportMode && viewer.role === "MASTER" ? "ADMIN" : viewer.role;
}

export function assertCompany(viewer: Viewer) {
  if (!viewer.companyId || (viewer.role === "MASTER" && !viewer.supportMode)) {
    throw new AuthError("This action belongs to a company workspace.");
  }
  return viewer.companyId;
}

export function assertCan(viewer: Viewer, permission: Permission) {
  if (viewer.role === "MASTER" && can("MASTER", permission)) return;
  if (!can(accessRole(viewer), permission)) {
    throw new AuthError("Your role cannot do that.");
  }
}
