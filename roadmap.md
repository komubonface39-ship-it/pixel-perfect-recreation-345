# Roadmap (from CBC master spec)
- [x] AI schemes inherit the selected school's saved opening, closing and half-term dates on generation; server reads by school/year/term, manual opening fallback when unset, existing documents unchanged. Calendar and form tests verify scheduling and school/year/term switches. Live form/generation verification blocked: requester's signed-in account is not recognized as System Administrator; existing access guard preserved. Not published.
- [x] Merit layout update: saved school logo, School Code information grid, redundant heading removed and trailing class analysis included in landscape print/PDF. 14 regression tests passed; signed-in Grade 7 marks, logo, print action, 390px layout and real/multi-page PDFs verified without changing records or calculations.
- [x] Separate End-Term Final Report: original individual report screen and combined PDF restored byte-for-byte; separate assessment approval/relative weights and immutable report versions, normalized consolidation, evidence-based optional remarks, school logo and individual/class/grade PDF preview. 34 focused tests passed; signed-in four-assessment consolidation, save/reopen, approval, bulk generation, logo/print/PDF, 360px fit, sign-out/re-sign-in persistence, weight-change regeneration with preserved comments, cross-school server denial and teacher approval/weight denial verified with temporary school records, then removed. Print notification leakage corrected; no deployment. Generative AI is not used for comments; result-based suggestions are provided instead.
- [x] Teacher subject editing: school curriculum and grade eligibility, confirmed timetable-impact changes, permanent subject-only saves and latest-assignment timetable validation. 23 tests passed; signed-in save/reload, grade-removal confirmation, cancel, unchanged teacher details/slots/class assignments, updated dropdowns, blocked stale generation and 360px fit verified with temporary records, then removed. Existing RLS and schema unchanged; separate-role denial not browser-tested.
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

## End-term reference layout
- [x] Matched the portrait reference in end-term preview/print/PDF: school header, separate assessment columns, raw totals, consolidated averages, comment/acknowledgement boxes and charts. 22 calculation tests passed; signed-in real learner, official logo, PDF download, 360px overflow and runtime checked. Fixed print spillover; checked print and export each fit one portrait page. Current learner has no approved results, so populated chart bars remain unverified; missing marks stay blank. Individual reports, calculations, saved comments, roles and database unchanged; no deployment.

## Automatic end-term updates
- [x] School-scoped marks save invalidation and cross-tab updates, five-second foreground fallback, live working reports/summaries and fresh print/PDF checks; finalized/historical versions unchanged.
- [x] In-module school/stage grading editor using existing school profile and audit trigger, validated ranges and explicit recalculation choice; no migrations or individual grading changes.
- [x] 61 focused tests passed. Temporary school: saved/reopened grading and remarks, missing mark entry and correction updated open report (70%, 75%), custom code applied, final 75% remained protected after correction while summary became 50%, one-page PDF/print, 360px fit and actor audit verified. Existing reports route/PDF unchanged. Separate-school and teacher denials covered by handler tests, not live alternate accounts; direct download event unavailable, generated download blob verified. Temporary school removed; no deployment.

## Flexible classes and streams
- [x] Existing class structure reused: nullable streams, per-school/grade duplicates prevented, stable class IDs and school-scoped learner rename sync.
- [x] Added rename/removal confirmation and learner dependency warnings; removal also protects inactive learners, assessments, timetable slots, progress notes and subject assignments.
- [x] Learner registration, profile and bulk review offer configured streams and No stream; missing streams explicitly save null. Class changes invalidate other screen caches; notification and portal labels handle null.
- [x] Pure scope/normalization tests and isolated database duplicate, rename and dependency checks run; temporary rows removed.
- [ ] Full signed-in school workflow verification: provided test account is absent from the database, and requester's signed-in preview has no accessible school. Publication and external Vercel deployment remain untouched.

## Planning calendar, breaks and TSC numbers
- [x] Academic Calendar and Break Management on schemes: registered teacher with live TSC number, stream, term opening date, weeks, teaching days, lessons per week, minutes per lesson, lessons per sub-strand, dated breaks with edit/delete and automatic rescheduling; expected completion and overrun warnings.
- [x] Records of Work follow the approved scheme on opening while confirmed lessons stay in place; lesson plans not yet taught follow new weeks/dates when the scheme is saved; lesson plans inherit teacher, stream, planned date and assessment methods.
- [x] Printed headings for all three documents: logo, school name and code, year, term, grade, stream, learning area, teacher and TSC number; break rows show dates and duration. TSC number editable from Teachers.
- [x] 71 focused tests pass. Signed-in check on the real Grade 7 scheme without saving: Week 5 half-term break moved lessons to Week 6 onward, 27-page A4 landscape PDF, 360px fit, record editor and TSC dialog render. Not exercised: saving a rescheduled scheme and the resulting record/lesson-plan updates on live data, and new AI generation.

## System enhancement list (Dec 2026)
All nine items built. 399 automated tests pass. Signed-in checks ran in two temporary schools (removed afterwards); nothing published.
- [x] 1. Teacher details editing, class-teacher ticks, edit history, teacher's own phone/gender/ID form. Verified: edit saved, history shows editor and time, own-profile save; another school's or unlinked teacher is refused.
- [x] 2. Morning and afternoon register. Verified: sessions save independently, correction logged, present-AM/absent-PM list, 360px fit, print view.
- [x] 3. Attendance report by boys/girls. Verified totals against known marks (6/0 morning, 4/2 afternoon, 83.3%), landscape A4 PDF, 360px fit.
- [x] 4. End-term one-click and bulk approval, one PDF or ZIP. Verified: 2 complete reports approved, 4 incomplete skipped with reasons, rerun approves none; 6-page PDF, 6-file ZIP, single-learner PDF, remark approval badge.
- [x] 5. Marks upload. Verified with a CSV: number matching, invalid/unmatched/missing/duplicate flags, overwrite only when ticked, template download. PDF/photo/Word reading not exercised.
- [x] 6. Calendar and subjects upload. Verified with a CSV read by the document reader: three terms with half-terms, existing subject gained grades only, publish. PDF/photo/Word not exercised.
- [x] 7. Letterheads. Verified in print view on analysis, library, sports talents and the attendance pages (initials fallback); real-logo rendering and career/clubs/trips/CSL prints not viewed (need records).
- [x] 8. Break days and teaching days affected, preview with confirm/cancel. Verified on the real Grade 7 scheme without saving: Wed-Fri and whole-week breaks, cancel leaves it unchanged.
- [x] 9. Typed "No stream" (also "None", "N/A", "-") stores no stream; duplicate refused.
- [x] School isolation: other school's records unreadable and unwritable; forged school IDs refused by end-term and upload functions. Closed a gap: attendance now requires the learner to belong to the record's school.
- [ ] Not exercised: saving a rescheduled scheme and the follow-on Records of Work / lesson plan updates on live data; uploads from PDF, photo and Word; letterhead with a real uploaded logo; teacher-role (non-admin) screens in the browser. Attendance report prints trailing blank pages for a short report (cosmetic, unconfirmed cause).

## School registration review
- [x] Application review on the Schools page: pending dashboard with status tabs and search, full application view (details, identifiers, contacts, location, documents, changes since original, history), approve / request correction / reject / cancel / reopen with confirmation and required reasons, applicant update-and-resubmit on the same record, generated Worshipper Edu code on approval, in-app decision notices, blocked school pages for unapproved schools. Database rules verified in a rolled-back run (non-admin refused, direct activation blocked, duplicate code refused, other user cannot resubmit); signed-in full cycle with a temporary school verified and removed; 13 rule tests.
- [ ] Email notices to applicants: blocked until an email sender domain is set up (in-app notices work now).
- [ ] Not tried signed in as a non-administrator applicant (blocked-page notice and applicant-only view are covered by rule tests and database checks only).

## Separate billing systems
- [x] School Management Billing: standard rates, fixed packages, per-school special rates/discounts/dates/status, invoices from live active learner and teacher counts, manual payment confirmation and reversal, balances; suspension closes school pages (enforced in the database), expiry is a warning only.
- [x] AI Planner Billing: four termly packages with separate scheme / lesson plan / upload limits, assign/renew, top-ups, limit adjustments, own invoices and payments, usage log; AI scheme and lesson-plan generation and AI document reading stop without credits, ordinary pages unaffected.
- [x] Billing page: two tabs for the System Administrator; school administrators see their own two statements. 427 tests pass; rules verified in a rolled-back database run (counts, rates, discount, overpayment, credit limits, refund, top-up, expiry, suspension, non-admin refusal); page viewed signed in on desktop and 360px.
- [ ] Not exercised in the browser: saving a subscription, invoice or payment on live data; a real AI generation against credits; the school administrator's view and the suspended-school notice (no such account available).

## My School Billing on the dashboard
- [x] Dashboard section for school administrators, head teachers and the System Administrator only: both subscription amounts (school management worked out from active learners, teachers, package, rates and discount), payment status, next renewal, outstanding balance, separate View Invoice and Pay Now, combined total for information only. Teachers and other schools refused by the database (checked).
- [x] Pay Now shows M-Pesa Send Money, the amount and the invoice number as reference; payment is still confirmed by the System Administrator.
- [x] M-Pesa number 0795638780 saved as the payment details (editable under Billing > How schools pay). No registered name was given.
- [ ] Not exercised: Pay Now and View Invoice with a real issued invoice (none exists yet); the dashboard signed in as a teacher (refusal checked in the database and by rule tests only).
