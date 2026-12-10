# Cost-first architecture and growth metrics

ScholarForge is bootstrapped. The product has to be useful for free, cost almost nothing per
student, and get cheaper as the verified catalog grows. This page records how.

## Where AI is used, and where it isn't

Plain code (no AI calls, no per-use cost):

| Feature | Implementation |
| --- | --- |
| Adaptive questionnaire branching | `src/lib/onboarding/engine.ts` |
| GPA calculations | `src/lib/gpa/` and the transcript editor |
| Eligibility filtering, ranking, sorting, categories | `src/lib/scholarships/ranking.ts`, `eligibility.ts` |
| Application prioritization, readiness, standard checklists | `src/lib/scholarships/checklist.ts` |
| Transcript generation, résumé formatting, PDF export | editors + `src/app/api/pdf` (headless Chromium, no AI) |
| Transcript PDF import | rule-based text parsing (`src/app/api/import`) |
| Application tracking, dashboard analytics | browser workspace / Supabase |
| Activity understanding (first pass) | rules (`src/lib/onboarding/extract.ts`); AI only refines it |

AI, only where it adds something code can't:

| Feature | Model (default) | Notes |
| --- | --- | --- |
| Discovering new scholarships (web search) | `claude-sonnet-5-5` | Only after the catalog, only for uncovered topics |
| Fetching official pages, extracting facts with quotes | `claude-haiku-5-5` | Quotes are verified by code |
| Understanding free-text activity descriptions | `claude-haiku-5-5` | Falls back to the rule-based reading |
| Founder curation drafts from a pasted official page | `claude-haiku-5-5` | Founder only |
| Writing assistance (résumé bullets) | `claude-sonnet-5-5` | Never invents facts; optional |

Every one of these goes through one spend guard (`src/lib/ai/spend.ts`): a monthly budget
(`AI_MONTHLY_BUDGET_USD`, $10 by default for founder testing), a daily budget, a site-wide daily
request limit, a per-request output-token cap and an emergency stop. Worst-case cost is reserved
before a call starts, concurrent reservations count against the budget, and the cost computed from
the usage the API reports is recorded afterwards. When a limit is hit, AI features pause and the app
keeps working: catalog matches, eligibility explanations, details, official links, sorting,
filtering, saving, checklists and the editors don't depend on AI.

## Catalog first

See [RESEARCH.md › Cost controls](RESEARCH.md#cost-controls). In short: search the verified catalog,
skip research when it already gives enough current matches, never search the same topic twice
within the reuse window, reuse recently verified pages, and only then reserve budget for targeted
research. Verified facts (with source quotes, never student data) are stored and shared, so each
new student costs less than the last. The founder dashboard shows the share of searches served
without live research and the cost per verified program.

## Free product

No payment, card or account is needed to see matches. Free: the questionnaire, discovery,
eligibility explanations, scholarship details, official application links, sorting and filtering,
and saving. Premium entitlements exist in code (`src/lib/scholarships/entitlements.ts`) but payments
are not active: while `PREMIUM_ENFORCED` is unset, everyone gets the premium tools.

## Privacy-preserving funnel analytics

First-party counts only (`src/lib/analytics`, `POST /api/events`). Each event is a name from a fixed
list plus a coarse source bucket; the server stores a daily total per (day, event, source).

- Funnel: visit → questionnaire start → questionnaire complete → matches shown → scholarship saved →
  application started. Also: shares, official links opened, searches with no matches, student
  feedback labels, and (server-side) whether a search needed paid research.
- Sources: instagram, tiktok, youtube, share, search, social, direct, other, from `?utm_source=` /
  `?ref=` or the referring site's host. Shared summaries link to `/discover?ref=share`.
- Not collected: user, session or device identifiers, cookies, IP addresses (used only in memory for
  abuse limits), URLs, referrer strings, profile answers, scholarship ids.
- Browsers with Do Not Track or Global Privacy Control send nothing. Funnel steps count once per
  tab session; the founder's own sessions aren't counted.

Campaign links: `https://<site>/?utm_source=instagram` (or `tiktok`, `youtube`), or straight to
`/discover?utm_source=tiktok`.

## Founder dashboard

`/app/founder` (founder unlock required) shows: AI requests, spend this month and today against the
budgets, spend by feature, research sessions, average cost per session, cost per verified program,
share of searches served without live research, catalog size and new programs (7 and 30 days), the
funnel with step-to-step rates and questionnaire completion, results by source, and aggregate
student feedback. Spend is computed from provider-reported usage at list prices; the Claude Console
shows the billed amount.

## Infrastructure

One Next.js app, Supabase free tier (or the local file store), no paid analytics, no extra AI
providers, no microservices. Storage is behind a small interface (`CatalogStore`), so it can move
when real demand justifies it.
