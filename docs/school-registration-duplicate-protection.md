# School registration duplicate protection

The database migration `0059_school_registration_duplicate_protection.sql` prevents a second school application from being created for the same institution.

## Checks

- Existing unique `schools.school_code` constraint remains the primary official school-code guard.
- School codes are compared after removing spaces and punctuation and converting to uppercase, covering legacy formatting differences.
- Ministry registration numbers, KNEC centre codes, and NEMIS/KEMIS codes are compared after the same normalization.
- The official school name and county are compared case-insensitively with repeated whitespace collapsed.
- The trigger runs when an application is first created and when its details are changed during resubmission.
- Transaction-scoped advisory locks serialize submissions sharing any identity key, reducing race conditions when two users submit the same school simultaneously.
- Rejected or cancelled records are retained as identity records; an applicant should reopen or correct the original application rather than create a second school.

## Applicant experience

A duplicate submission is rejected by the database with a clear error. The registration form already displays Supabase RPC errors, so the applicant sees the reason and can contact Worshipper Edu support if the name-and-county match is a different institution.

## Verification checklist

Run these checks against a staging database after applying migrations 0058 and 0059:

1. Submit a new school and confirm it creates one school and one application.
2. Submit the same official school code again and confirm the existing unique constraint rejects it.
3. Submit the same official name and county with a different school code and confirm the duplicate guard rejects it.
4. Submit the same KNEC, NEMIS/KEMIS, or Ministry registration identifier with different punctuation or spacing and confirm it is rejected.
5. Resubmit the original application after a correction request and confirm its own school is not treated as a duplicate.
6. Submit the same identity from two separate test accounts at nearly the same time and confirm only one registration succeeds.
7. Submit two genuinely different schools in different counties and confirm both are accepted.

The name-and-county rule is intentionally conservative. If two separate institutions genuinely share the same official name in one county, contact Worshipper Edu support for review rather than creating a duplicate record.
