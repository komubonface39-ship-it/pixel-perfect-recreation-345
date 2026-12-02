<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules
- Teacher grade eligibility uses versioned entries in the existing teachers.subjects array; decode legacy names and enforce scoped registrations on new timetable generation, preserving existing slots and avoiding schema or identity changes.
- The local library barrel exposes reusable presentation controls and imports its CSS theme, not database constants or school/session providers; catalog extraction reads that barrel so consumer metadata describes the actual public API.
- Schemes use the existing planning route and lesson tables with nullable template fields; named landscape print pages isolate scheme sizing from other reports.
- Learners directory reads use the shared learner-directory query helper with database filters, stable ordering and bounded range queries; bulk promotion collects all matching active IDs before updates so pagination never silently limits the operation.
- Platform identity is centralized in src/lib/brand.ts and shared branding components; school identity is always sourced separately from school records to prevent provider branding from replacing institutions.
- School data isolation is enforced in database policies via security-definer helpers (is_school_staff, can_manage_school, is_system_admin); never rely on UI hiding alone.
- Roles live only in public.user_roles, scoped per school (school_id null only for system_admin); the first account to sign up becomes system admin.
- Signed-in pages live under src/routes/_authenticated and read the active school from SchoolProvider (src/lib/school-context.tsx).
- Privileged lookups (finding users by email) go through server functions that verify can_manage_school first.
- Report previews derive learning-area totals from recorded term assessments; shared pure calculation helpers keep previews and tests consistent, while database triggers enforce report approval permissions.
- End-term reports have a separate route, assessment eligibility/weight rules and immutable versioned snapshots; authenticated server functions calculate from school-scoped source records before privileged snapshot writes, keeping individual reports and assessment marks unchanged.
- End-term presentation uses assessment columns and a scoped portrait sheet; show normalized exam percentages with raw totals, preserving weighted term averages and printing selected subject remarks separately when present.

- Absence notifications: per-school settings + deduped notification log (unique learner/date/channel); sending is gated on provider config (Twilio env for SMS, email scaffold for email) and failures are recorded, never faked. End-of-day sends run via the managed schedule hitting /api/public/jobs/absence-notifications.

- Performance display uses school-scoped stage bands via usePerformanceSettings; mappings are pure and receive bands explicitly, preserving raw marks and numeric rankings. Percentage ranges are inclusive whole-number bands; fractional percentages are classified by their floor to avoid gaps. PP1/PP2 use Lower Primary.
- Merit exam analysis groups assessments by term, normalized title and kind; comparisons use common recorded subjects/learners, and school rankings exclude classes without scores rather than inventing values.
- Curriculum Library & AI Planner (/curriculum-planner, cl_* tables, curriculum-library bucket) is System Administrator-only: RLS uses is_system_admin and every server function re-checks the role, because the module is platform-wide rather than school-scoped.
- Generated schemes take strand/sub-strand from approved cl_curriculum_entries via allocateSlots; the AI only writes per-lesson wording, so official structure is never invented.
- cl_generated_docs saves use an optimistic version check and a trigger copies the prior version into cl_doc_versions, so edits never silently overwrite.
- AI planner schemes retain existing JSON field names (including remarks for Reflection) and validate complete per-slot responses before saving; supporting PDFs enrich teaching only and never replace approved curriculum structure.
- Records of Work printing maps current lesson status to readable coverage text, uses lesson reflection separately from teaching-log reflections, and keeps a named landscape page so other reports remain unchanged.
- Planning and Records of Work routes import their shared preview workspace from src/components/planning-workspace.tsx, never from each other, so route code splitting remains safe and school-scoped records are not duplicated.
- Curriculum AI Planner is the sole sidebar planning entry; its Records of Work documents use cl_generated_docs kind records_of_work with approved-scheme/curriculum snapshots, existing version history and school-filtered admin server functions, avoiding new tables while preserving legacy planning URLs and records.
- Scheme calendar entries (breaks, assessments, events) live in SchemeContent.special_entries, separate from rows, so lesson counts and lesson-plan slots never include them; src/lib/scheme-calendar.ts merges them for display.
- Records of Work optionally snapshots per-lesson scheme outcomes/activities alongside official curriculum fields; shared presentation helpers preserve legacy content and distinguish planned content from reported teaching without rewriting records.
- Consumer font-head requirements live in author-owned .lovable/system.md because file-copy attach excludes the preview root document head.
- Timetables: one `timetables` row per school level/term/year/name holds that level's period, subject, activity and logo settings; `timetable_slots` link to it, so generating or editing one level never touches another, while clash checks read other levels' slots for the same term/year (teacher/room by actual minutes). The scheduling engine in src/lib/timetable-engine.ts stays pure and tested.

- End-term drafts follow live school marks via save invalidation and 5-second checks; export rechecks data, never altering finalized/history snapshots.
- End-term scale overrides use school profile metadata, manager validation, optimistic writes and school auditing; individual grading stays unchanged.
- Bulk learner intake extracts rows into an editable review (AI only for PDF/image, spreadsheets parsed in the browser), then inserts through the existing learners table under RLS; uploads live in the private learner-intake bucket under a school-id folder and are never auto-applied.
