/** Pure rules for reviewing an uploaded marks document before anything is saved. */
export interface DocMark { number: string; name: string; mark: string }
export interface ClassLearner { id: string; first_name: string; last_name: string; assessment_number: string | null }
export type MarkFlag = "unmatched" | "duplicate" | "missing" | "invalid" | "name_match" | "overwrite" | "unchanged";
export interface ReviewRow extends DocMark { key: number; learnerId: string | null; byName: boolean; selected: boolean }

export const normNumber = (v: string | null | undefined) => (v ?? "").replace(/\s+/g, "").toUpperCase();
const normName = (v: string) => v.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean).sort().join(" ");

/** "45", "45.5", "45/50" and "45 %" read as 45; anything else (AB, X, blank) is not a number. */
export function parseMark(v: string): number | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(?:\/\s*\d+(?:[.,]\d+)?|%)?\s*$/.exec(v);
  return m ? Number(m[1]!.replace(",", ".")) : null;
}

/**
 * The permanent Assessment Number decides the match. A name is only tried when the row has no number at all,
 * and then only an exact, unique full-name match in this class counts (flagged for checking).
 */
export function matchLearner(row: DocMark, learners: ClassLearner[]): { learnerId: string | null; byName: boolean } {
  const n = normNumber(row.number);
  if (n) return { learnerId: learners.find((l) => normNumber(l.assessment_number) === n)?.id ?? null, byName: false };
  const name = normName(row.name);
  if (!name) return { learnerId: null, byName: false };
  const hits = learners.filter((l) => normName(`${l.first_name} ${l.last_name}`) === name);
  return hits.length === 1 ? { learnerId: hits[0]!.id, byName: true } : { learnerId: null, byName: false };
}

export function toReviewRows(doc: DocMark[], learners: ClassLearner[]): ReviewRow[] {
  return doc.filter((r) => r.number.trim() || r.name.trim() || r.mark.trim()).map((r, key) => ({ ...r, key, ...matchLearner(r, learners), selected: false }));
}

export function rowFlags(row: ReviewRow, all: ReviewRow[], existing: Map<string, number | null>, max: number): MarkFlag[] {
  const flags: MarkFlag[] = [];
  if (!row.learnerId) flags.push("unmatched");
  else if (all.some((o) => o.key !== row.key && o.learnerId === row.learnerId)) flags.push("duplicate");
  if (row.byName && row.learnerId) flags.push("name_match");
  const mark = parseMark(row.mark);
  if (!row.mark.trim()) flags.push("missing");
  else if (mark == null || mark < 0 || mark > max) flags.push("invalid");
  else if (row.learnerId) {
    const old = existing.get(row.learnerId);
    if (old != null) flags.push(old === mark ? "unchanged" : "overwrite");
  }
  return flags;
}
const BLOCKING: MarkFlag[] = ["unmatched", "duplicate", "missing", "invalid"];
export const canSave = (flags: MarkFlag[]) => !flags.some((f) => BLOCKING.includes(f));

/** New marks are ticked; rows that would replace a saved mark stay unticked until the teacher chooses them. */
export function defaultSelection(rows: ReviewRow[], existing: Map<string, number | null>, max: number): ReviewRow[] {
  return rows.map((r) => { const f = rowFlags(r, rows, existing, max); return { ...r, selected: canSave(f) && !f.includes("overwrite") && !f.includes("unchanged") }; });
}
export const learnersNotInDocument = (rows: ReviewRow[], learners: ClassLearner[]) => learners.filter((l) => !rows.some((r) => r.learnerId === l.id));

export function marksToSave(rows: ReviewRow[], existing: Map<string, number | null>, max: number) {
  return rows.filter((r) => r.selected && canSave(rowFlags(r, rows, existing, max))).map((r) => ({ learnerId: r.learnerId!, score: parseMark(r.mark)! }));
}

/** Finds the number, name and mark columns of a spreadsheet by their headings; null when the headings are not recognisable. */
export function marksFromSheet(rows: string[][]): DocMark[] | null {
  for (let h = 0; h < Math.min(rows.length, 15); h++) {
    const head = rows[h]!.map((c) => c.toLowerCase());
    const find = (re: RegExp, not?: RegExp) => head.findIndex((c) => re.test(c) && !(not?.test(c)));
    const number = find(/assess|upi|nemis|index|learner (no|id)|\bno\.?$|number/, /phone|adm|^s\/?n|serial/);
    const name = find(/name|learner|pupil|student/, /assess|number|\bno\b/);
    const mark = find(/mark|score|total|result|out of|\/\s*\d+|%/);
    if (mark < 0 || (number < 0 && name < 0)) continue;
    return rows.slice(h + 1).map((r) => ({ number: number < 0 ? "" : r[number] ?? "", name: name < 0 ? "" : r[name] ?? "", mark: r[mark] ?? "" })).filter((r) => r.number || r.name);
  }
  return null;
}

export function templateCsv(learners: ClassLearner[]) {
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  return ["Assessment Number,Learner Name,Mark", ...learners.map((l) => [l.assessment_number ?? "", `${l.first_name} ${l.last_name}`, ""].map(esc).join(","))].join("\r\n");
}
