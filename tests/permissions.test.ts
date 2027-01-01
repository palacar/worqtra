import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { can, PERMISSIONS, permissionForPath, technicianForbiddenPath, type Permission, type RoleName } from "../src/lib/permissions";

const expected: Record<RoleName, Permission[]> = {
  TECHNICIAN: ["jobs.view", "schedule.view", "time.view"],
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
    assert.equal(permissionForPath("/settings/team"), "team.manage");
    assert.equal(permissionForPath("/settings/forms"), "forms.manage");
    assert.equal(permissionForPath("/settings"), null);
    assert.equal(permissionForPath("/master/companies/1"), "tenants.manage");
    assert.equal(permissionForPath("/jobs/abc"), "jobs.view");
    assert.equal(permissionForPath("/jobs/new"), "jobs.write");
    assert.equal(permissionForPath("/dashboard"), null);
    assert.equal(permissionForPath("/expenses"), "expenses.view");
  });

  it("blocks technician expense pages and APIs", () => {
    assert.equal(technicianForbiddenPath("/expenses"), true);
    assert.equal(technicianForbiddenPath("/api/expenses"), true);
    assert.equal(technicianForbiddenPath("/jobs"), false);
    assert.equal(technicianForbiddenPath("/jobs/new"), true);
    assert.equal(technicianForbiddenPath("/opportunities"), true);
    assert.equal(technicianForbiddenPath("/api/opportunities/abc/accept"), true);
    assert.equal(technicianForbiddenPath("/api/vendor/compliance"), true);
    assert.equal(technicianForbiddenPath("/requests/abc"), false);
    assert.equal(technicianForbiddenPath("/forms"), true);
    assert.equal(technicianForbiddenPath("/settings/forms"), true);
    assert.equal(technicianForbiddenPath("/settings/team"), true);
    assert.equal(technicianForbiddenPath("/team"), true);
    assert.equal(technicianForbiddenPath("/settings"), false);
    assert.equal(technicianForbiddenPath("/pricebook"), true);
    assert.equal(technicianForbiddenPath("/pricing-guide"), true);
  });
});
