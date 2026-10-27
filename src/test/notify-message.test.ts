import { describe, expect, it } from "vitest";
import { eligibleAbsences, messageFor, recipientFor, renderTemplate, type AbsenceRow, type LearnerContact } from "@/lib/notify-message";

const learner: LearnerContact = {
  id: "l1",
  first_name: "Amina",
  last_name: "Kio",
  grade: "Grade 7",
  stream: "East",
  guardian_name: "Mary Kio",
  guardian_phone: "+254700000001",
  guardian_email: "mary@example.com",
};

describe("renderTemplate", () => {
  it("fills every placeholder", () => {
    const out = renderTemplate("{{school}}: {{learner}} ({{class}}) absent on {{date}}. Dear {{guardian}}", {
      school: "Kinyambu", learner: "Amina Kio", class: "Grade 7 East", date: "2026-10-27", guardian: "Mary Kio",
    });
    expect(out).toBe("Kinyambu: Amina Kio (Grade 7 East) absent on 2026-10-27. Dear Mary Kio");
  });
});

describe("eligibleAbsences", () => {
  const rows: AbsenceRow[] = [
    { id: "1", learner_id: "a", reason: null, status: "absent" },
    { id: "2", learner_id: "b", reason: "Sick", status: "absent" },
    { id: "3", learner_id: "c", reason: null, status: "present" },
    { id: "4", learner_id: "d", reason: null, status: "late" },
    { id: "5", learner_id: "e", reason: null, status: "authorized" },
  ];

  it("only includes genuine absences, never present, late or authorised", () => {
    expect(eligibleAbsences(rows, false).map((r) => r.learner_id)).toEqual(["a", "b"]);
  });

  it("unexplained-only skips absences that have a reason", () => {
    expect(eligibleAbsences(rows, true).map((r) => r.learner_id)).toEqual(["a"]);
  });
});

describe("recipientFor", () => {
  it("uses the guardian phone for SMS and email for email", () => {
    expect(recipientFor(learner, "sms")).toBe("+254700000001");
    expect(recipientFor(learner, "email")).toBe("mary@example.com");
  });

  it("returns null when the contact detail is missing or blank", () => {
    expect(recipientFor({ ...learner, guardian_phone: "  " }, "sms")).toBeNull();
    expect(recipientFor({ ...learner, guardian_email: null }, "email")).toBeNull();
  });
});

describe("messageFor", () => {
  it("falls back to a generic guardian greeting", () => {
    const msg = messageFor("Dear {{guardian}}, {{learner}} was absent on {{date}}", "Kinyambu", { ...learner, guardian_name: null }, "2026-10-27");
    expect(msg).toBe("Dear Parent/Guardian, Amina Kio was absent on 2026-10-27");
  });
});
