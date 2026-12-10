# Verified scholarship catalog

`verified.json` holds scholarship records that a person has checked against the
scholarship's **official** page. It is validated against `scholarshipSchema`
(`src/lib/scholarships/schema.ts`) at build time and on every load; an invalid
record fails the catalog tests.

Rules for adding a record:

1. Every field comes from the official page (or an authorized data provider).
   If the page does not state something, leave it `null` or empty. Never fill
   amounts, deadlines or eligibility from memory or third-party listings.
2. `sources[].checkedAt` is the date you read the page. Records older than
   120 days are shown as "needs re-checking".
3. `deadline.date` is set only when the page states a specific date with a year.
4. Conditions the app cannot check (essays topics, specific memberships, etc.)
   go in `eligibility.other` so students confirm them themselves.
5. `focus` uses concept ids from `src/lib/scholarships/concepts.ts`.

The fastest way to add records is the founder curation tool (`/app/founder`):
paste the official page text, review the extracted fields, then export the
reviewed records as JSON and append them here.

The catalog shipped empty because the official provider sites could not be
reached from the environment where this code was written; no record was added
without verification.
