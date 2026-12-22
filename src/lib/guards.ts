import { can, type Permission, type RoleName } from "@/lib/permissions";

export type Viewer = {
  userId: string;
  email: string;
  name: string;
  role: RoleName;
  companyId: string | null;
  supportMode?: boolean;
  preferredLanguage?: "en" | "es";
};

export class AuthError extends Error {
  constructor(message = "You do not have access to that.") {
    super(message);
    this.name = "AuthError";
  }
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
