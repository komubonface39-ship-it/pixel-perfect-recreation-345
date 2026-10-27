import { describe, it, expect } from "vitest";
import {
  canParentSeeReport,
  nextLinkStatuses,
  summarizeAttendance,
  projectLearnerForParent,
  validateContactUpdate,
  announcementVisibleToParent,
  canReplyToMessage,
} from "@/lib/parent-portal";

describe("parent report visibility", () => {
  it("only approved (published) reports are visible to parents", () => {
    expect(canParentSeeReport("approved")).toBe(true);
    expect(canParentSeeReport("draft")).toBe(false);
    expect(canParentSeeReport("submitted")).toBe(false);
  });
});

describe("link status flow", () => {
  it("pending links can be approved or revoked", () => {
    expect(nextLinkStatuses("pending")).toEqual(["approved", "revoked"]);
  });
  it("approved links can only be revoked", () => {
    expect(nextLinkStatuses("approved")).toEqual(["revoked"]);
  });
  it("revoked links are final history", () => {
    expect(nextLinkStatuses("revoked")).toEqual([]);
  });
});

describe("attendance summary", () => {
  it("counts present and late as attended and computes the rate", () => {
    const s = summarizeAttendance([
      { status: "present", days: 40 },
      { status: "late", days: 5 },
      { status: "absent", days: 3 },
      { status: "authorized", days: 2 },
    ]);
    expect(s.total).toBe(50);
    expect(s.attended).toBe(45);
    expect(s.rate).toBe(90);
  });
  it("returns a null rate when there are no records", () => {
    expect(summarizeAttendance([]).rate).toBeNull();
  });
});

describe("learner projection for parents", () => {
  it("keeps identity fields and drops guardian contacts and enrolment internals", () => {
    const row = {
      id: "l1",
      school_id: "s1",
      assessment_number: "ASN-1",
      first_name: "Amina",
      last_name: "Odhiambo",
      gender: "female",
      grade: "Grade 7",
      stream: "East",
      status: "active",
      guardian_name: "Secret Name",
      guardian_phone: "0700000000",
      guardian_email: "g@example.com",
      date_of_birth: "2012-01-01",
      previous_school: "Old School",
      enrollment_date: "2024-01-08",
    };
    const out = projectLearnerForParent(row);
    expect(out["assessment_number"]).toBe("ASN-1");
    expect(out["grade"]).toBe("Grade 7");
    expect(out).not.toHaveProperty("guardian_name");
    expect(out).not.toHaveProperty("guardian_phone");
    expect(out).not.toHaveProperty("guardian_email");
    expect(out).not.toHaveProperty("date_of_birth");
    expect(out).not.toHaveProperty("previous_school");
  });
});

describe("contact update validation", () => {
  it("requires at least one contact detail", () => {
    expect(validateContactUpdate({ phone: "", email: "" })).toContain("Provide a phone number, an email address, or both.");
  });
  it("accepts a valid phone only", () => {
    expect(validateContactUpdate({ phone: "+254 700 123 456", email: "" })).toEqual([]);
  });
  it("rejects a malformed email", () => {
    expect(validateContactUpdate({ phone: "", email: "not-an-email" })).toContain("Email address looks invalid.");
  });
});

describe("announcement visibility", () => {
  it("parents see published announcements only for schools they are linked to", () => {
    expect(announcementVisibleToParent({ published: true, school_id: "s1" }, ["s1"])).toBe(true);
    expect(announcementVisibleToParent({ published: false, school_id: "s1" }, ["s1"])).toBe(false);
    expect(announcementVisibleToParent({ published: true, school_id: "s2" }, ["s1"])).toBe(false);
  });
});

describe("message flow", () => {
  it("staff can reply to open or replied messages but not closed ones", () => {
    expect(canReplyToMessage("open")).toBe(true);
    expect(canReplyToMessage("replied")).toBe(true);
    expect(canReplyToMessage("closed")).toBe(false);
  });
});
