import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { can, PERMISSIONS, permissionForPath, type Permission, type RoleName } from "../src/lib/permissions";

const expected: Record<RoleName, Permission[]> = {
  TECHNICIAN: ["jobs.view", "schedule.view", "time.view", "expenses.view"],
  MANAGER: PERMISSIONS.filter((permission) => !["team.manage", "company.settings", "tenants.manage"].includes(permission)),
  ADMIN: PERMISSIONS.filter((permission) => permission !== "tenants.manage"),
  MASTER: ["tenants.manage"],
};

describe("role permissions", () => {
  for (const role of Object.keys(expected) as RoleName[]) {
    it(`${role} matches the permission matrix`, () => {
      for (const permission of PERMISSIONS) {
        assert.equal(can(role, permission), expected[role].includes(permission), `${role} ${permission}`);
      }
    });
  }

  it("maps sensitive routes to permissions", () => {
    assert.equal(permissionForPath("/reports"), "reports.view");
    assert.equal(permissionForPath("/team"), "team.manage");
    assert.equal(permissionForPath("/settings"), "company.emailTemplates");
    assert.equal(permissionForPath("/master/companies/1"), "tenants.manage");
    assert.equal(permissionForPath("/jobs/abc"), "jobs.view");
    assert.equal(permissionForPath("/dashboard"), null);
  });
});
