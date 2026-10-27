// Clubs & co-curricular helpers — pure functions shared by the page and tests.

export const CLUB_CATEGORIES = [
  "club",
  "society",
  "arts",
  "music",
  "drama",
  "debate",
  "environmental",
  "technology",
  "other",
] as const;

export const CATEGORY_LABELS: Record<string, string> = {
  club: "Club",
  society: "Society",
  arts: "Arts Group",
  music: "Music",
  drama: "Drama",
  debate: "Debate",
  environmental: "Environmental",
  technology: "Technology",
  other: "Other",
};

export const MEMBER_ROLES = ["member", "president", "vice_president", "secretary", "treasurer", "organising_secretary"] as const;

export const ROLE_LABELS_CLUB: Record<string, string> = {
  member: "Member",
  president: "President",
  vice_president: "Vice President",
  secretary: "Secretary",
  treasurer: "Treasurer",
  organising_secretary: "Organising Secretary",
};

export type AttendanceRow = { learner_id: string; status: "present" | "absent" | "excused" };

export type ClubAttendanceSummary = { present: number; absent: number; excused: number; meetings: number; rate: number };

/** Per-learner attendance totals across a club's meetings. Present and excused count as attended. */
export function summarizeClubAttendance(rows: AttendanceRow[], meetingCount: number): Map<string, ClubAttendanceSummary> {
  const map = new Map<string, ClubAttendanceSummary>();
  for (const r of rows) {
    const s = map.get(r.learner_id) ?? { present: 0, absent: 0, excused: 0, meetings: meetingCount, rate: 0 };
    s[r.status]++;
    map.set(r.learner_id, s);
  }
  for (const s of map.values()) {
    s.meetings = meetingCount;
    s.rate = meetingCount > 0 ? Math.round(((s.present + s.excused) / meetingCount) * 1000) / 10 : 0;
  }
  return map;
}

/** Case-insensitive search across a membership list. */
export function filterMembers<T extends { name: string; assessment_number: string; grade: string }>(members: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return members;
  return members.filter((m) => m.name.toLowerCase().includes(q) || m.assessment_number.toLowerCase().includes(q) || m.grade.toLowerCase().includes(q));
}
