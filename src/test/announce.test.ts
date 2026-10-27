import { describe, expect, it } from "vitest";
import {
  allowedChannels,
  canSendNow,
  dedupeRecipients,
  estimatePaidMessages,
  renderTemplate,
  validateAnnouncement,
  type ResolvedRecipient,
} from "@/lib/announce";

describe("announcement validation", () => {
  const base = { title: "Sports day", body: "Sports day is Friday.", channels: ["in_app"], audience: { all_parents: true } };
  it("accepts a complete routine announcement", () => {
    expect(validateAnnouncement(base)).toEqual([]);
  });
  it("requires title, body, channel and audience", () => {
    const errors = validateAnnouncement({ title: "", body: "", channels: [], audience: {} });
    expect(errors.length).toBe(4);
  });
  it("rejects unknown channels", () => {
    expect(validateAnnouncement({ ...base, channels: ["pigeon"] })).toContain("Unknown channel: pigeon");
  });
  it("rejects past schedule times", () => {
    const past = new Date(Date.now() - 3600_000).toISOString();
    expect(validateAnnouncement({ ...base, scheduledFor: past })).toContain("Schedule time is in the past.");
  });
  it("caps message length at 1600 characters", () => {
    expect(validateAnnouncement({ ...base, body: "x".repeat(1601) })).toContain("Message is too long (1600 characters max).");
  });
});

describe("template rendering", () => {
  it("fills placeholders and leaves unknown ones", () => {
    expect(renderTemplate("Dear {{guardian}}, {{learner}} at {{school}}", { guardian: "Mary", learner: "Ali", school: "Elm" }))
      .toBe("Dear Mary, Ali at Elm");
    expect(renderTemplate("Hi {{name}} {{other}}", { name: "Jo" })).toBe("Hi Jo {{other}}");
  });
});

describe("recipient dedupe", () => {
  it("keeps each user once", () => {
    const list: ResolvedRecipient[] = [
      { kind: "parent", userId: "u1", learnerId: "l1", name: "A", email: null, phone: null },
      { kind: "parent", userId: "u1", learnerId: "l2", name: "A", email: null, phone: null },
      { kind: "staff", userId: "u2", learnerId: null, name: "B", email: null, phone: null },
    ];
    expect(dedupeRecipients(list)).toHaveLength(2);
  });
});

describe("parent contact preferences", () => {
  it("in-app is always allowed", () => {
    expect(allowedChannels(["in_app", "email", "sms"], { allow_email: false, allow_sms: false })).toEqual(["in_app"]);
  });
  it("respects opt-outs", () => {
    expect(allowedChannels(["email", "sms"], { allow_email: true, allow_sms: false })).toEqual(["email"]);
  });
  it("no recorded preference means school defaults apply", () => {
    expect(allowedChannels(["email", "sms"], null)).toEqual(["email", "sms"]);
  });
});

describe("send gating", () => {
  it("approved announcements can send immediately", () => {
    expect(canSendNow("approved", null)).toBe(true);
  });
  it("scheduled announcements send only when due", () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    const future = new Date(Date.now() + 3600_000).toISOString();
    expect(canSendNow("scheduled", past)).toBe(true);
    expect(canSendNow("scheduled", future)).toBe(false);
  });
  it("drafts and sent announcements cannot send", () => {
    expect(canSendNow("draft", null)).toBe(false);
    expect(canSendNow("sent", null)).toBe(false);
  });
});

describe("cost visibility", () => {
  it("counts only paid channels", () => {
    expect(estimatePaidMessages(10, ["in_app"])).toBe(0);
    expect(estimatePaidMessages(10, ["in_app", "sms"])).toBe(10);
    expect(estimatePaidMessages(10, ["email", "sms"])).toBe(20);
  });
});
