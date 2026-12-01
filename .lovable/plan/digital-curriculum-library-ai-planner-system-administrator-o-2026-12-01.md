# Digital Curriculum Library & AI Planner (System Administrator only)

## What exists today (inspected)
- Planning page (`planning.tsx`): school-scoped schemes, lessons, work-covered, print header.
- `curriculum_designs` table + private storage, AI PDF extraction (`curriculum.functions.ts`, Lovable AI, server-side).
- OCR helper (`ocr.functions.ts`), `is_system_admin()` helper, roles in `user_roles`.
- Repo migrations end at 0033; no 0034/0035 files found — nothing will touch them.

## Stage 1 — Database & storage (needs your approval)
New tables, all locked to system admins via `is_system_admin(auth.uid())`:
- `cl_documents` — title, grade (PP1–12), learning area, document type, level, academic year, file path, status, extraction state.
- `cl_curriculum_entries` — strand, sub-strand, outcomes, inquiry questions, experiences, competencies, values, PCIs, resources, assessment; status draft/approved.
- `cl_generated_docs` — kind (scheme/lesson plan), metadata, editable content, status draft/approved, version number, parent scheme link.
- `cl_doc_versions` — saved history for every edit (no overwriting).
- New private bucket `curriculum-library`, signed URLs only, admin-only storage policies.
Existing tables (schemes, lessons, curriculum_designs) are not changed.

## Stage 2 — Library & extraction
- New pages under `/curriculum/*`: Dashboard, Library, Designs, Generate Scheme, Generate Lesson Plan, My Documents, Settings.
- Upload with progress, PDF preview, search/filter, edit metadata, delete with confirmation.
- Server-side extraction (text + OCR for scanned pages), review/edit/approve screen; missing fields left blank, never invented.

## Stage 3 — Generators
- Scheme generator: grade, area, year, term, weeks, lessons/week, approved design → editable weekly table. Only approved strands/outcomes are passed to the AI.
- Lesson plan generator from a scheme week/lesson: full lesson info, curriculum info, 3-stage procedure table, differentiation, remedial, enrichment, homework, reflection, evaluation.
- Progress display, error messages and retry.

## Stage 4 — My Documents & printing
- Edit, save draft, approve, duplicate, search, delete, version history, "Generate lesson plan" from scheme.
- A4 print/PDF with school name, logo, details, tables and signature blocks.

## Stage 5 — Testing
- Non-admin roles blocked at database and server; upload/preview, extraction, approval, generation, editing, printing; existing tests still pass.

## Security
- Every server function checks system admin before work; RLS on every table; nothing public.
