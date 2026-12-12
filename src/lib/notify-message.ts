import { classLabel } from "@/lib/class-match";
/** Pure helpers for absence notification messages — shared by preview, sending and tests. */

export type NotifyVars = {
  school: string;
  learner: string;
  class: string;
  date: string;
  guardian: string;
};

/** Replaces {{school}}, {{learner}}, {{class}}, {{date}}, {{guardian}} placeholders. */
export function renderTemplate(template: string, vars: NotifyVars): string {
  return template
    .replaceAll("{{school}}", vars.school)
    .replaceAll("{{learner}}", vars.learner)
    .replaceAll("{{class}}", vars.class)
    .replaceAll("{{date}}", vars.date)
    .replaceAll("{{guardian}}", vars.guardian);
}

export type AbsenceRow = { id: string; learner_id: string; reason: string | null; status: string };
export type LearnerContact = {
  id: string;
  first_name: string;
  last_name: string;
  grade: string;
  stream: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  guardian_email: string | null;
};

/** Only genuine absences qualify — never present, late or authorised. When unexplainedOnly, a recorded reason skips the learner. */
export function eligibleAbsences(rows: AbsenceRow[], unexplainedOnly: boolean): AbsenceRow[] {
  return rows.filter((r) => r.status === "absent" && (!unexplainedOnly || !r.reason));
}

export type Channel = "sms" | "email";

/** Recipient address for a channel; null means the school has no contact detail for that channel. */
export function recipientFor(learner: LearnerContact, channel: Channel): string | null {
  const value = channel === "sms" ? learner.guardian_phone : learner.guardian_email;
  return value?.trim() || null;
}

export function messageFor(
  template: string,
  schoolName: string,
  learner: LearnerContact,
  date: string,
): string {
  return renderTemplate(template, {
    school: schoolName,
    learner: `${learner.first_name} ${learner.last_name}`,
    class: classLabel(learner.grade, learner.stream, " "),
    date,
    guardian: learner.guardian_name?.trim() || "Parent/Guardian",
  });
}
