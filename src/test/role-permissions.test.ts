import { describe, expect, it } from "vitest";
import {
  canAccessWorkspaceArea,
  canAdministerSchool,
  canManageLearnerRecords,
} from "@/lib/role-permissions";

describe("role workspace permissions", () => {
  it("reserves platform and school administration for administrators", () => {
    expect(canAccessWorkspaceArea(["parent"], "platform")).toBe(false);
    expect(canAdministerSchool(["headteacher"])).toBe(false);
    expect(canAdministerSchool(["school_admin"])).toBe(true);
    expect(canAdministerSchool([], true)).toBe(true);
  });

  it("limits parent and learner navigation to relevant areas", () => {
    for (const role of ["parent", "learner"] as const) {
      expect(canAccessWorkspaceArea([role], "overview")).toBe(true);
      expect(canAccessWorkspaceArea([role], "family")).toBe(true);
      expect(canAccessWorkspaceArea([role], "school")).toBe(false);
      expect(canAccessWorkspaceArea([role], "teaching")).toBe(false);
      expect(canAccessWorkspaceArea([role], "insights")).toBe(false);
    }
  });

  it("keeps teacher planning and teaching areas available", () => {
    expect(canAccessWorkspaceArea(["teacher"], "teaching")).toBe(true);
    expect(canAccessWorkspaceArea(["class_teacher"], "insights")).toBe(true);
    expect(canAccessWorkspaceArea(["librarian"], "teaching")).toBe(false);
  });

  it("does not give deputy headteachers blanket learner record management", () => {
    expect(canManageLearnerRecords(["deputy_headteacher"])).toBe(false);
    expect(canManageLearnerRecords(["headteacher"])).toBe(true);
    expect(canManageLearnerRecords(["school_admin"])).toBe(true);
    expect(canManageLearnerRecords([], true)).toBe(true);
  });
});
