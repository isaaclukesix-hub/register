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

## Live research

For the step-by-step validation run (preflight, fictional session, reuse test, your real profile,
quality rubric, and carrying a match through to an application), follow
[FOUNDER_VALIDATION.md](FOUNDER_VALIDATION.md).

Live research has not been run against the real web from the development environment (no API key
there). This is how to run it yourself, in your own environment. It spends real money, bounded by
the AI budget: $10 a month and $2 a day by default (`AI_MONTHLY_BUDGET_USD`, `AI_DAILY_BUDGET_USD`).
Raise them only deliberately, and keep the Console spend limit at or below what you're willing to pay.

1. In the Claude Console: create an API key, enable web search for the organization (Settings ›
   Privacy or the web search setting), and set a monthly spend limit you're comfortable with.
2. Create `.env.local` (gitignored; never commit it) with at least:
   ```
   ANTHROPIC_API_KEY=<your key>
   SCHOLARSHIP_RESEARCH_ENABLED=true
   FOUNDER_ACCESS_CODE=<12+ random characters>
   ```
   Leave `SCHOLARSHIP_RESEARCH_PUBLIC` unset so only you can trigger research.
3. `npm run build && npm run start`.
4. Either use the browser (unlock `/founder`, then answer the questions at `/discover`; results
   appear first from the catalog, then live research streams in), or run the scripted check:
   ```
   FOUNDER_ACCESS_CODE=<same code> node scripts/live-research-check.mjs http://localhost:3000
   ```
   Add `--deep` for a comprehensive session (up to 16 searches, 30 pages, $1.50 by default),
   `--fresh` to search topics again that were researched in the last 30 days, and
   `--profile ./.data/me.json` to use your real profile from a file that stays out of git
   (`.data/` is gitignored). The script prints each activity, the verified programs, the browse
   list, rejections and estimated cost, and saves the full report under `.data/`.
   A second run with the same profile reuses topics already searched (the report's "Topics reused"),
   so it costs less; that is intended.
5. Open `/app/founder`: "Operating costs" shows spend against the budget, requests, average cost
   per session and the share of searches served without live research. "Last research report" (browser runs) for searches run, sources
   consulted, candidates, verified, duplicates, expired and ineligible removed, final
   recommendations and estimated cost. "Research catalog" lists what was stored; approve or remove
   records there, and use "Re-verify due records" to re-check stale ones.

Target for a comprehensive test: 25 or more legitimate opportunities. Count only recommendations
and browse items you have checked on the official page yourself. Don't lower the verification
rules to reach the number; if it falls short, the report shows where candidates were lost
(not found, could not verify, expired, ineligible), which tells us what to improve.

Label each result: Excellent match, Useful, Irrelevant, Incorrect eligibility, Expired, Broken link,
Previously unknown, and later Applied or Awarded. The counts on `/app/founder` are the product's
real-world quality signal.

## Before charging anyone

Payments are not active. `PREMIUM_ENFORCED` stays unset (everyone gets premium tools) until you have
validated that results are useful and completed the privacy and legal review in COMPLIANCE.md.
