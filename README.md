# Worshipper Edu

**Worshipper Edu** is a school-management platform developed by **Worshipper Technologies**.

> Empowering Education Through Technology

The platform supports school administration and learning workflows, including learner and staff records, CBC assessment and reporting, attendance, parent and learner portals, curriculum planning, timetabling, billing, notifications, and AI-supported teaching resources.

## Technology

The application is built with:

- React and TypeScript
- Vite
- TanStack Router / TanStack Start
- Supabase for authentication, PostgreSQL data, and related backend services
- Drizzle SQL migration files

The application uses school-scoped roles and database row-level security (RLS). Changes to authentication, database access, or hosting must preserve existing school data isolation.

## Local development

Requirements: Node.js and npm.

```sh
git clone https://github.com/komubonface39-ship-it/pixel-perfect-recreation-345.git
cd pixel-perfect-recreation-345
npm install
npm run dev
```

Configure the environment variables required by the application in a local `.env` file. Never commit real credentials, access tokens, service-role keys, payment secrets, or other private configuration.

Use `.env.example` as the safe template for documenting required variable names. Keep actual values in the appropriate local or hosting-provider secret settings.

## Database and migrations

Database changes are maintained under `drizzle/migrations/`.

**Important:** Do not reset the production database, manually edit migration history, or run pending migrations against production until the migration journal has been reconciled with the actual Supabase migration state and a verified backup is available.

Any database change must preserve:

- Existing school, learner, staff, parent, and assessment records.
- Supabase authentication and existing user accounts.
- School-level data isolation and row-level security policies.
- Existing storage objects and document access rules.
- Payment and billing records.

Review migration changes carefully and test them against a non-production database before production use.

## Security guidance

- Keep Supabase service-role credentials on trusted server-side code only.
- Do not expose private environment variables to browser code.
- Authorize school access on the server and enforce data access with RLS.
- Verify payment status with the payment provider before recording financial outcomes.
- Keep database backups and uploaded storage objects covered by a tested recovery plan.

## Project ownership and development

This repository is the source code for Worshipper Edu. Review changes on a separate branch and through a pull request before merging them into the production branch. Do not deploy database or payment changes solely because a code change has been committed.
