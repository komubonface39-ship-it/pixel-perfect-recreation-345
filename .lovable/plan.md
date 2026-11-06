# AI Curriculum Knowledge Library — Implementation Plan

## What exists today (inspected)
- **Curriculum Designs tab** (Planning page): staff upload a KICD PDF (max 10 MB), AI reads it into strands/sub-strands (outcomes, inquiry questions, experiences, resources, assessment), staff review, then save. Stored per school, one record per learning area + grade, with entries kept as one list.
- **Schemes of Work**: built lesson-by-lesson by hand. Picking a sub-strand fills the fields from the saved design. **There is no AI scheme generator yet** — it will be new, not a modification.
- No lesson-notes or assessment generators exist yet.
- AI already runs through the built-in Lovable AI (no new paid service or outside API).

## What we will build (in stages, each one checked before the next)

**Stage 1 — Library and document storage**
- New "Curriculum Library" page: upload PDF, DOCX, TXT (DOC accepted for storage; text reading for DOC is limited, flagged clearly).
- Details: title, learning area, grade, level, strand, sub-strand, category, academic year, publisher/source, description, upload date.
- Visibility: **Platform-wide** (only system admins can publish), **School** (that school only), **Personal** (uploader plus school admins).
- Status: Uploaded → Processing → Needs review → Approved for AI → Archived. Nothing is ever auto-deleted.
- Versioning: "Replace with new version" keeps the old version and its references, marks it superseded.
- Original files kept in private storage.

**Stage 2 — Reading and review (reuses the current extraction)**
- Extend the existing reader to also pull core competencies, values, contemporary issues and **page numbers**.
- Large documents are read page-section by page-section in the background, with progress shown.
- Each strand/sub-strand becomes its own searchable record linked to its document and page.
- Low-confidence or missing fields highlighted; reviewers correct, then approve for AI use.
- Existing saved Curriculum Designs are copied in as school records (originals untouched) so there is one system, not two.

**Stage 3 — Search**
- Filters for grade, learning area, strand, sub-strand, category, title, plus keyword/concept search.
- Meaning-based (vector) search on approved records, always narrowed first by grade and learning area.

**Stage 4 — AI Scheme of Work generator**
- On a scheme: choose term, weeks, lessons per week, strands to cover → "Generate with AI".
- AI receives only approved records for that exact grade + learning area, from the school's own, platform-wide, or permitted personal sources.
- Each lesson: week, lesson no., strand, sub-strand, outcome, inquiry question, detailed step-by-step experiences, teacher activities, learner activities, resources, assessment, competencies, values, PCIs, references.
- Rules enforced: never invent strands/outcomes; curriculum text and AI teaching suggestions shown separately; missing curriculum information stated, not filled in.
- Teacher reviews a draft before anything is saved; each lesson has a "Sources" button showing document, strand, sub-strand and page.
- A retrieval log records which sources were used per generation (visible to admins).

**Stage 5 — Lesson notes and assessment generators**
- Same retrieval and source display, launched from a lesson or scheme row.

## Safety
- Only new tables, columns and storage — no existing records, tables or rules are removed or weakened.
- New access rules use the existing school-isolation checks; private documents never leave their school.
- Upload checks: file type, size (20 MB), required fields.
- I will show you each database change and ask before applying it. Nothing is published without your approval.

## Costs
- Reading a document and creating search data happens once per upload; generation only when a teacher clicks Generate. Uses your workspace AI credits.

## Technical details
- Tables: `curriculum_documents` (metadata, scope enum platform/school/personal, school_id nullable only for platform, owner_id, status, version, supersedes_id, storage_path), `curriculum_knowledge` (document_id, page_from/to, grade, learning_area, strand, sub_strand, outcomes, experiences, inquiry, competencies, values, pcis, resources, assessment, confidence, approved, embedding vector), `curriculum_retrievals` (log). GRANTs + RLS via `is_school_staff`, `can_manage_school`, `is_system_admin`; platform rows readable by any staff.
- pgvector + `google/gemini-embedding-2`; a security-definer search function applies scope + grade/area filters before similarity ranking.
- DOCX text via a Worker-safe zip/XML reader; PDFs via the existing AI file reading, chunked by page ranges.
- Generation: `openai/gpt-6-astra` on the Responses API, streamed, strict JSON schema, with `curriculum_requirement` vs `ai_suggestion` fields and source IDs per lesson.
- Lessons table gains nullable `teacher_activities`, `learner_activities`, `references_text`, `source_ids`.
- Tests for scope filtering, grade/area isolation and the "no invented strands" validator.

## Questions to confirm on approval
- Which roles may upload and approve at school level (suggest: school admin, headteacher, deputy; teachers upload Personal only)?
- Should we start with Stages 1–2 only and review before continuing?
