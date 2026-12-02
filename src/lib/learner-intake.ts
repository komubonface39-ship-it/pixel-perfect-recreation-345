import { GRADES } from "@/lib/grades";

/** Fields the bulk intake can fill; mirrors the single-learner registration form. */
export const INTAKE_FIELDS = ["first_name", "last_name", "assessment_number", "admission_number", "gender", "date_of_birth", "grade", "stream", "guardian_name", "guardian_phone", "guardian_email", "previous_school"] as const;
export type IntakeField = (typeof INTAKE_FIELDS)[number];
export type IntakeRow = Record<IntakeField, string> & { key: string; source: string; uncertain: IntakeField[] };

export const FIELD_LABELS: Record<IntakeField, string> = {
  first_name: "First name", last_name: "Last name", assessment_number: "Assessment no.", admission_number: "Admission no.", gender: "Gender",
  date_of_birth: "Date of birth", grade: "Grade", stream: "Stream", guardian_name: "Parent/guardian", guardian_phone: "Guardian phone", guardian_email: "Guardian email", previous_school: "Previous school",
};
export const REQUIRED_FIELDS: IntakeField[] = ["first_name", "last_name", "assessment_number", "admission_number", "gender", "grade", "stream"];

let seq = 0;
export function blankRow(source = "Manual entry", defaults: Partial<Record<IntakeField, string>> = {}): IntakeRow {
  const row = Object.fromEntries(INTAKE_FIELDS.map((f) => [f, ""])) as Record<IntakeField, string>;
  return { ...row, ...defaults, key: `r${Date.now().toString(36)}${(seq++).toString(36)}`, source, uncertain: [] };
}

const HEADER_ALIASES: [IntakeField | "full_name", RegExp][] = [
  ["assessment_number", /assess|upi|nemis|kcpe.?index|learner.?id/],
  ["admission_number", /adm/],
  ["first_name", /first.?name|given/],
  ["last_name", /last.?name|surname|family/],
  ["guardian_phone", /(phone|tel|mobile|contact)/],
  ["guardian_email", /mail/],
  ["guardian_name", /parent|guardian/],
  ["date_of_birth", /birth|d\.?o\.?b/],
  ["gender", /gender|sex/],
  ["grade", /grade|class|level/],
  ["stream", /stream/],
  ["previous_school", /previous|former|from.?school/],
  ["full_name", /name/],
];

export function mapHeader(header: string): IntakeField | "full_name" | null {
  const h = header.toLowerCase().trim();
  if (!h) return null;
  return HEADER_ALIASES.find(([, re]) => re.test(h))?.[0] ?? null;
}

export function splitName(full: string): { first_name: string; last_name: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return { first_name: parts[0] ?? "", last_name: "" };
  return { first_name: parts[0]!, last_name: parts.slice(1).join(" ") };
}

export function normalizeGender(v: string): string {
  const s = v.trim().toLowerCase();
  if (/^(f|female|girl)$/.test(s)) return "Female";
  if (/^(m|male|boy)$/.test(s)) return "Male";
  return "";
}

export function normalizeGrade(v: string): string {
  const s = v.trim().toLowerCase().replace(/\s+/g, " ");
  if (!s) return "";
  const pp = s.match(/^pp ?([12])$/);
  if (pp) return GRADES.find((g) => g.toLowerCase() === `pp${pp[1]}`) ?? "";
  const n = s.match(/^(?:grade|gd|g|class|std)?\.? ?(\d{1,2})$/);
  if (n) return GRADES.find((g) => g === `Grade ${Number(n[1])}`) ?? "";
  return GRADES.find((g) => g.toLowerCase() === s) ?? "";
}

/** Returns ISO yyyy-mm-dd or "" when the date cannot be read unambiguously (day-first, Kenyan convention). */
export function normalizeDate(v: string | number): string {
  if (typeof v === "number" && v > 1000 && v < 80000) {
    const d = new Date(Math.round((v - 25569) * 86400000));
    return d.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return valid(+m[1]!, +m[2]!, +m[3]!);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return valid(+m[3]!, +m[2]!, +m[1]!);
  return "";
}
function valid(y: number, mo: number, d: number): string {
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return "";
  return dt.toISOString().slice(0, 10);
}

/** Converts raw cells into a review row; values that cannot be normalized are kept blank and flagged, never guessed. */
export function rowFromRecord(rec: Partial<Record<IntakeField | "full_name", string | number>>, source: string, defaults: Partial<Record<IntakeField, string>> = {}, uncertain: IntakeField[] = []): IntakeRow {
  const row = blankRow(source);
  const flags = new Set<IntakeField>(uncertain);
  for (const f of INTAKE_FIELDS) {
    const raw = rec[f];
    if (raw === undefined || raw === null || String(raw).trim() === "") continue;
    const text = String(raw).trim();
    if (f === "gender") { row.gender = normalizeGender(text); if (!row.gender) flags.add(f); }
    else if (f === "grade") { row.grade = normalizeGrade(text); if (!row.grade) flags.add(f); }
    else if (f === "date_of_birth") { row.date_of_birth = normalizeDate(raw); if (!row.date_of_birth) flags.add(f); }
    else row[f] = text;
  }
  if (rec.full_name && (!row.first_name || !row.last_name)) {
    const n = splitName(String(rec.full_name));
    row.first_name ||= n.first_name; row.last_name ||= n.last_name;
  }
  for (const [k, v] of Object.entries(defaults) as [IntakeField, string][]) if (!row[k] && v) row[k] = v;
  row.uncertain = [...flags];
  return row;
}

export function rowsFromSheet(records: Record<string, unknown>[], source: string, defaults: Partial<Record<IntakeField, string>> = {}): IntakeRow[] {
  return records.map((r) => {
    const mapped: Partial<Record<IntakeField | "full_name", string | number>> = {};
    for (const [h, v] of Object.entries(r)) {
      const f = mapHeader(h);
      if (f && mapped[f] === undefined && (typeof v === "string" || typeof v === "number")) mapped[f] = v;
    }
    return rowFromRecord(mapped, source, defaults);
  }).filter((r) => r.first_name || r.last_name || r.assessment_number || r.admission_number);
}

export function missingFields(row: IntakeRow): IntakeField[] {
  const miss = REQUIRED_FIELDS.filter((f) => !row[f].trim());
  if (row.gender && !["Female", "Male"].includes(row.gender)) miss.push("gender");
  if (row.grade && !GRADES.includes(row.grade)) miss.push("grade");
  return miss;
}

export type ExistingLearner = { id: string; assessment_number: string; admission_number: string; first_name: string; last_name: string; grade: string };
export type DuplicateMatch = { kind: "existing"; learner: ExistingLearner; by: string } | { kind: "batch"; by: string };

const norm = (s: string) => s.trim().toUpperCase();
/** Finds clashes with registered learners or with other rows in the same batch, by assessment or admission number. */
export function findDuplicates(rows: IntakeRow[], existing: ExistingLearner[]): Map<string, DuplicateMatch> {
  const out = new Map<string, DuplicateMatch>();
  const byAsmt = new Map(existing.map((l) => [norm(l.assessment_number), l]));
  const byAdm = new Map(existing.map((l) => [norm(l.admission_number), l]));
  const seenA = new Set<string>(); const seenB = new Set<string>();
  for (const r of rows) {
    const a = norm(r.assessment_number); const b = norm(r.admission_number);
    const ex = (a && byAsmt.get(a) && { l: byAsmt.get(a)!, by: "assessment number" }) || (b && byAdm.get(b) && { l: byAdm.get(b)!, by: "admission number" });
    if (ex) { out.set(r.key, { kind: "existing", learner: ex.l, by: ex.by }); continue; }
    if (a && seenA.has(a)) out.set(r.key, { kind: "batch", by: "assessment number" });
    else if (b && seenB.has(b)) out.set(r.key, { kind: "batch", by: "admission number" });
    if (a) seenA.add(a); if (b) seenB.add(b);
  }
  return out;
}
