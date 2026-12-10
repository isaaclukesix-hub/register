# Founder testing

Founder mode lets you use every feature without payment, label results, and add real scholarships
from official pages. It is private to the browser where you unlock it.

## Turn it on

1. Set `FOUNDER_ACCESS_CODE` on the server to a random string of at least 12 characters
   (for example the output of `openssl rand -base64 24`). Keep it out of the repository.
2. Restart the server, open `/founder`, and enter the code. The server sets an httpOnly cookie for
   30 days containing an HMAC derived from the code (the code itself is never stored in the browser).
   Attempts are limited to 5 per 15 minutes per IP. Changing the code signs every browser out.
3. `/app/founder` now shows your tools, and a "Founder" badge appears in discovery.

## Test with your own information

- Go to `/discover` and answer as yourself. Nothing leaves your browser except the search request
  (your answers, used to rank, not stored by the server) and, if an AI key is configured, the activity
  description you type.
- Turn on "Save on this device" if you want your answers kept between visits, or save scholarships
  to a workspace (local, or your account if Supabase is configured).
- Never put your personal profile into source code, screenshots, commits, analytics or shared test
  fixtures. The repository's tests use fictional records at `example.org` only.

## Label results

Open a result and use the feedback buttons: Excellent match, Useful, Irrelevant, Incorrect eligibility,
Expired, Broken link, Previously unknown opportunity. Counts appear on `/app/founder`. Problem labels
(irrelevant, incorrect eligibility, expired, broken link) point to data or matching fixes.

## Add real scholarships

On `/app/founder`, paste the official page URL and its text, then choose "Draft a record" (requires
`ANTHROPIC_API_KEY`). Review every field against the official page, fix anything wrong, and save. You
can also paste or write a record by hand; it is validated against the schema before it can be saved.
Saved records are used by discovery on that device. Export them as JSON to propose additions to
`src/data/scholarships/verified.json` after checking each one again.

## Before charging anyone

Payments are not active. `PREMIUM_ENFORCED` stays unset (everyone gets premium tools) until you have
validated that results are useful and completed the privacy and legal review in COMPLIANCE.md.
