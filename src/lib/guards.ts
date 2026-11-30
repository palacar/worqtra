import { can, type Permission, type RoleName } from "@/lib/permissions";

export type Viewer = {
  userId: string;
  email: string;
  name: string;
  role: RoleName;
  companyId: string | null;
};

export class AuthError extends Error {
  constructor(message = "You do not have access to that.") {
    super(message);
    this.name = "AuthError";
  }
}

export function assertCompany(viewer: Viewer) {
  if (viewer.role === "MASTER" || !viewer.companyId) {
    throw new AuthError("This action belongs to a company workspace.");
  }
  return viewer.companyId;
}

export function assertCan(viewer: Viewer, permission: Permission) {
  if (!can(viewer.role, permission)) {
    throw new AuthError("Your role cannot do that.");
  }
}
