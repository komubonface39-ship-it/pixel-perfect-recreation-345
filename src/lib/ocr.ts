export type OcrKind = "learner" | "marks" | "book";
export type OcrCell = { key: string; value: string; confidence: number };
export type OcrResult = { fields: OcrCell[]; rows: { cells: OcrCell[] }[] };

export const LOW_CONFIDENCE = 0.75;
export const isLowConfidence = (c: number) => c < LOW_CONFIDENCE;

export const OCR_FIELDS: Record<OcrKind, { fields: string[]; rowFields: string[]; prompt: string }> = {
  learner: {
    fields: ["first_name", "last_name", "admission_number", "gender", "date_of_birth", "grade", "stream", "guardian_name", "guardian_phone", "guardian_email"],
    rowFields: ["none"],
    prompt: "This is a learner admission/registration form. Fill `fields`; date_of_birth as YYYY-MM-DD; rows must be empty.",
  },
  marks: {
    fields: ["none"],
    rowFields: ["assessment_number", "name", "score"],
    prompt: "This is a class marks sheet. Return one row per learner with assessment_number, name and numeric score only; fields must be empty.",
  },
  book: {
    fields: ["title", "author", "subject", "publisher", "edition", "isbn"],
    rowFields: ["none"],
    prompt: "This is a book cover, title page or book record. Fill `fields`; rows must be empty.",
  },
};

export const FIELD_LABELS: Record<string, string> = {
  first_name: "First name", last_name: "Last name", admission_number: "Admission no.", gender: "Gender",
  date_of_birth: "Date of birth", grade: "Grade", stream: "Stream", guardian_name: "Guardian name",
  guardian_phone: "Guardian phone", guardian_email: "Guardian email", assessment_number: "Assessment no.",
  name: "Name", score: "Score", title: "Title", author: "Author", subject: "Subject", publisher: "Publisher",
  edition: "Edition", isbn: "ISBN",
};

/** Normalises an assessment number for matching scanned rows to registered learners. */
export const normAssessment = (s: string) => s.replace(/\s+/g, "").toUpperCase();

/** Matches scanned mark rows to learners by Assessment Number; unmatched rows are returned separately, never guessed. */
export function matchScannedMarks<L extends { id: string; assessment_number: string }>(rows: { cells: OcrCell[] }[], learners: L[]) {
  const byNo = new Map(learners.map((l) => [normAssessment(l.assessment_number), l.id]));
  const matched: Record<string, string> = {};
  const unmatched: string[] = [];
  for (const r of rows) {
    const no = r.cells.find((c) => c.key === "assessment_number")?.value ?? "";
    const score = r.cells.find((c) => c.key === "score")?.value.trim() ?? "";
    const id = byNo.get(normAssessment(no));
    if (id && score !== "") matched[id] = score;
    else unmatched.push(no || r.cells.find((c) => c.key === "name")?.value || "(blank)");
  }
  return { matched, unmatched };
}
