# School onboarding email setup

The onboarding workflow uses the Resend email API. It does not send messages until the sender is configured.

## Required deployment environment variables

Set these as server-side secrets in the environment that actually hosts the app (Lovable Cloud secrets when deployed on Lovable Cloud; Vercel environment variables only when deployed on Vercel):

- `RESEND_API_KEY`: API key from the Resend account.
- `RESEND_FROM_EMAIL`: sender on a domain verified in Resend, for example `Worshipper Edu <noreply@worshipperedu.com>`. Do not use a free `@gmail.com` sender.
- `APP_URL`: public application URL, for example `https://your-production-domain`.
- `CRON_SECRET`: long random secret used to authorize the scheduled reminder endpoint. Configure the same value in the scheduler's Authorization header as `Bearer <CRON_SECRET>`.

Verify the sending domain in Resend before enabling real delivery. Do not commit secrets to Git.

## Database

Apply `drizzle/migrations/0058_school_onboarding_emails.sql` and `drizzle/migrations/0059_school_registration_duplicate_protection.sql` to the Supabase database before deploying the application code. The onboarding table is service-role only; no client policies or direct user writes are granted. The duplicate-protection migration adds a database trigger, so checks also apply to direct RPC calls and concurrent submissions—not only the registration form.

## Schedule

`vercel.json` runs `/api/public/jobs/school-onboarding` daily at 07:00 UTC (10:00 East Africa Time) only when the app is deployed on Vercel. For a Lovable Cloud deployment, create a scheduled job in Lovable Cloud (More → Database → Manage → Jobs) that sends an authenticated GET request to `/api/public/jobs/school-onboarding` once daily at 07:00 UTC. Set the request header to `Authorization: Bearer <CRON_SECRET>` using the same server-side secret configured in the app. Do not expose the secret in client-side code.

The reminder is eligible after 72 hours; because this schedule runs daily, actual delivery can be up to about 24 hours later. The job checks due reminders and re-checks school membership and pending applications before delivery.

## Behaviour and safeguards

- A successful login triggers one idempotent onboarding record per user.
- System Administrators are excluded.
- Users with a school-scoped role or a pending/correction-requested school application are excluded.
- The welcome email is sent once after success. Provider failures are recorded and become retryable on the user's next authenticated app visit; the app re-check runs in the authenticated route shell as well as the auth callback.
- A school-scoped role automatically cancels pending reminders.
- The scheduled job checks membership and pending applications again before sending.
- Teacher/staff copy tells users to ask their existing school administrator to add them; it explicitly warns against registering a duplicate school.
- Email delivery state and provider errors are stored in `school_onboarding_emails`, which is inaccessible to anon/authenticated clients.

## Verification checklist

1. Apply the migration.
2. Configure and verify the Resend sender domain and deployment secrets.
3. Deploy the application.
4. Sign in with a confirmed test account that has no school role or pending application; confirm one welcome email and one queue row.
5. Sign in again; confirm no second welcome email.
6. Add a school-scoped role; confirm the reminder is cancelled.
7. For a separate test account, set `reminder_due_at` to a past timestamp and call the scheduled endpoint with the Bearer secret; confirm one reminder.
8. Confirm a second job run does not send a duplicate.
