# Library rules
- Registration opts into StreamSelect's typed-name mode while other selectors stay unchanged; blank or typed No stream values still save through streamValue to preserve nullable storage.
- Printable school reports use the shared ReportLetterhead (src/components/report-letterhead.tsx; jsPDF variant in src/lib/pdf-letterhead.ts), which reads only the active school's own logo path and falls back to initials.
- Uploaded marks lists and calendars are read by one authenticated server function (src/lib/doc-extract.functions.ts) that saves nothing; review and saving happen in the browser under RLS, with marks matched by Assessment Number.
- End-term remark approvals live inside the saved comments JSON and are derived server-side (carryApprovals), so edited remarks lose approval; bulk approval recalculates per learner and skips incomplete ones.
- Break edits that move lessons are held as drafts in the schedule panel and applied only after the scheduleChanges() preview is confirmed; typed "No stream" variants normalize to no stream in normStream() and the database norm_stream().
- Attendance stores one row per learner, date and session (morning/afternoon); the afternoon reuses the authorized status for early departure, and day-based consumers (notifications, analytics, portals, progress) read only the morning row so totals never double.
