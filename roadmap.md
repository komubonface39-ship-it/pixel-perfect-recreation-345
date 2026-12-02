# Roadmap (from CBC master spec)
- [x] Merit list: exam-scoped full-width print, counts, comparisons/declines, class/subject rankings and existing marks-entry/scan access. Synthetic 30-learner desktop/mobile/PDF checked; actual exam verification unavailable because the database has no classes, terms or assessments. Readable pagination replaces shrinking unlimited classes onto one page.
- [x] School performance settings: four stage editors, database validation/admin policies, shared grade-aware displays, 220 tests pass. Live validation/save/toast/readback and mobile checked; ordinary-role permission attempts and real marks recalculation require populated accounts/exams.
- [x] Match existing schemes of work to uploaded CBC template: eleven columns, TSC number, saved inquiry/values/experiences/reflection, school heading, landscape print. 192 tests passed; sample mobile/PDF checked, blank-page print issue corrected. Real-school save verification is blocked by the current account having no school access.
- [x] Learners directory: database search, grade filtering and 50-row pagination; promotion covers all matching pages. Eight focused tests pass, including 10,051-row pagination; signed-in page loads without errors, but live populated-directory verification requires an account with school access.
- [x] Worshipper Edu branding: shared identity, navy/gold/white theme, navigation/auth/metadata, school-safe report attribution and responsive checks (179 tests pass; reference logo absent; live PDFs unverified because accessible schools have no classes)
- [x] Phase 1: sign-in, roles, multi-school, dashboard, learners, teachers, classes/streams, staff access, audit log
- [x] Learner profiles, editing, transfers, grade progression, history
- [x] Learner documents (upload, view, delete on learner profile)
- [x] Fix stream mismatch hiding learners in marks entry
- [x] Subjects/learning areas, academic years & terms
- [x] Attendance (register, corrections log)
- [x] Attendance: termly reports
- [x] Attendance: parent notifications (settings, templates, preview, send, history, retry, end-of-day schedule; SMS needs Twilio link, email needs sender domain)
- [x] Assessments & bulk marks entry, CBC report cards (preview, submission, approval, printing, dashboard count; signed-in flow verified)
- [x] Career guidance (questionnaires by grade/term/pathway, review & guidance comments, career exploration, printable learner summaries, school-configured 40/60 weighting with disclaimer, admin question/scoring settings)
- [x] Sports & inter-school competitions (sports, teams, coaches, training, events/fixtures by level, eligibility-checked registrations by Assessment Number, results/medals, approved disciplinary incidents, printable reports)
- [x] Clubs & co-curricular (clubs/societies with patrons and rules, membership by Assessment Number with requests & approval, meetings/attendance, projects & achievements, printable termly reports)
- [x] Educational trips & visits (trip planning, budgets, approval flow with DB-enforced confirmation guard, consent/payment/attendance tracking, risk checklists, emergency procedures, printable registers)
- [x] Community Service Learning (projects linked to learning objectives with DB-enforced approval guard, groups & supervisors, session attendance & tasks, reflections with teacher feedback, school-rubric assessment, private evidence uploads, printable summaries)
- [x] Library (catalogue with categories/ISBN/shelf, accession-numbered copies, issue/renew/return with school loan rules, reservations, overdue tracking, condition reporting, printable stock & history reports)
- [x] Parent & Guardian Portal (verified links with school approval + identity notes, published report cards only, attendance summaries, announcements, events, absence notifications, controlled contact updates, parent messages, access log)
- [x] Learner portal (approved account links by Assessment Number with supervision notes, published report cards, assessment feedback, attendance, learning areas, career questionnaires, clubs, sports, library loans, announcements; read-only for official records)
- [x] Central notifications & communication (targeted announcements by grade/class/staff/parents, draft→approve→send workflow, in-app/email/SMS channels with honest delivery status, templates, scheduling, recipient dedupe, parent contact preferences, per-send recipient cap, audit trail)
- [x] Advanced reports & analytics (class performance with missing-vs-zero marks, learning-area comparison, learner progress, attendance trends, enrolment/graduation, co-curricular participation, report approval status; filters, print, CSV export)
- [x] QA & launch-readiness review (all 23 pages load signed-in; 135 automated tests pass; security scan clean; hardened helper-function permissions; fixed portal queries firing before session load; mobile layouts verified at 360px; auth/reset/error messages verified)
- [ ] External config before production: Twilio SMS sender, email sender domain, verify daily backups under More → Database → Manage → Backups

## Detailed CBC AI schemes
- [x] Detailed individual-lesson generation with approved selections and optional private supporting PDFs; no migrations.
- [x] Ten-column editable table and paginated A4 landscape printing matching the reference.
- [x] 23 focused tests passed; generated four real lessons, checked blank reflections, edited/saved/read back, and verified mobile/desktop plus four-page A4 landscape PDF with repeated headers. Supporting PDF text reading and citation validation tested; live enrichment awaits suitable supporting PDFs in the library. No deployment or push.

## Records of Work printing
- [x] Matched the eight-column reference with WORK COVERED and separate lesson outcomes/activities, retaining coverage/date/remark controls and legacy content. Signed-in existing 48-lesson record, unsaved edit/print preview, mobile fit and repeated A4 PDF headings verified; 34 tests passed. No saved records, permissions or migrations changed; no deployment.
- [x] Built curriculum-linked Records of Work in the AI Planner using approved schemes/design entries and existing versioned documents. Editable work/dates/statuses/remarks/evidence, calendar entries excluded from lesson counts, progress, history, legacy-school-record access and A4 landscape printing. Verified create/edit/AI remark/save/readback/My Documents/history on a verification copy of an actual curriculum scheme; mobile fit and repeated PDF headings verified, temporary copies removed, 52 focused tests pass. Existing schemes are still drafts and need approval before creating records. No migrations or deployment; non-admin denial verified in handler regression tests, not by signing in as another user.
- [x] Consolidated sidebar planning navigation under Curriculum AI Planner and added its Records of Work tab within the existing System Administrator guard. Verified all eight tabs and school Records of Work signed in on desktop/mobile; legacy planning and records URLs still work, no runtime errors, 26 focused tests pass. No data, permissions or publishing changes.
- [x] Added direct Records of Work navigation reusing the shared planning workspace. Verified mobile/desktop navigation signed in as requester, selected a populated school scheme, and confirmed its saved Covered status, teaching date and comments in the table and PDF. Original planning page works; 17 focused tests pass. No data changes or deployment.
- [x] Print current saved lesson status as Covered / Partially Covered / Not Covered / Postponed; print actual teaching date, lesson CBC remark and teaching-log comments separately without changing stored records.
- [x] 17 focused tests passed; five-page A4 landscape sample PDF verified with repeated headers and all four statuses. Live school-record verification unavailable: the requester's signed-in account has no accessible school. No migrations, deployment or push.
