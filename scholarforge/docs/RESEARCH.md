# Live scholarship research

How ScholarForge finds real scholarships when the verified catalog has nothing to offer, and how it
keeps that research honest, private and affordable.

## Pipeline

```
profile ──► planner ──► Stage A: discover leads ──► Stage B: fetch official page ──► extract with quotes
 (browser)  (server)    (research model +            (extraction model +           (extraction model,
                         web_search)                  web_fetch)                    structured output)
                                                                                         │
results ◄── rank (browse vs recommend) ◄── dedupe ◄── validate against the fetched page ◄┘
   ▲                                                         │
   └──────────── shared research catalog ◄───────────────────┘ (verified facts + provenance only)
```

1. **Catalog first.** `/api/scholarships/search` streams catalog, research-catalog and curated
   results immediately (`runDiscovery`). Students can read and act on these while research runs.
2. **Plan** (`src/lib/research/planner.ts`). Deterministic tasks from the profile: freshman and
   departmental scholarships at each listed college, state programs, community foundations,
   homeschool programs, the intended field, activity themes, combinations of experiences
   (for example finance club + teaching → financial literacy education), merit, and need or
   first-generation only when the student said so. Trimmed to the session's search budget with
   colleges first.
3. **Stage A: leads** (`anthropic.ts › discoverLeads`). One request per task to the research model
   with `web_search_20260209` (`max_uses` = the task's share of the budget, approximate US location
   with the student's state, `allowed_callers: ["direct"]`). The model returns candidate programs
   with official URLs as JSON. Directory and aggregator URLs are dropped; a lead is a lead, never a
   fact.
4. **Stage B: verification** (`fetchOfficialPage`, `extractPrograms`). For each lead (best first,
   capped per task), the extraction model fetches the page with `web_fetch_20260309`
   (`max_uses: 1`, `max_content_tokens: 15000`, direct calls only). The server keeps the page text
   exactly as the tool returned it (PDFs are decoded server-side). A second, structured-output call
   reads that text and returns each program with a short exact quote for every fact.
5. **Validation** (`validate.ts`). A fact survives only if its quote appears on the fetched page
   (normalized for whitespace, case, quotes and dashes) and the quote actually states the value
   (dates and dollar amounts are re-parsed from the quote). Then:
   - name not on the page → rejected as fabricated;
   - directory page, fee to apply, unsafe URL → rejected;
   - amount or date without support → set to unknown and flagged;
   - opening date after deadline, deadline > 18 months out → dates dropped and flagged;
   - page for an earlier award year → deadline dropped and flagged (an old page never proves a
     program is open); past deadline → closed;
   - eligibility limits without a quote → kept (so nobody is told they qualify on a guess) and the
     record is marked `needs_info`;
   - application link on an unrelated domain the page doesn't mention → removed and flagged.
6. **Status.** `open_verified`, `upcoming_verified`, `needs_info` (deadline confirmed, some
   eligibility unconfirmed) are recommendable. `deadline_unconfirmed` (real program, this year's
   deadline not confirmed) goes to a separately labeled browse list. `closed` and `unverified` are
   never shown as recommendations.
7. **Rank** (`ranking.ts`). Profile alignment, confirmed vs. possible eligibility, preferences,
   university and state relevance, award size, deadline timing, effort and documents the student
   already has. No win probabilities. Categories: Apply first, Strongest personal matches,
   University-specific, Quick applications, High-value, Local and state, You may not have known
   about. Hard eligibility failures are excluded with the reason.
8. **Store** (`store.ts`). Verified records (any status except closed/unverified) are upserted into
   the shared research catalog as they are found, and later sessions skip pages checked within
   `RESEARCH_REVERIFY_DAYS`.

## Providers and models

| Purpose | Default | Why |
| --- | --- | --- |
| Planning searches and naming leads | `claude-sonnet-5-5` + web search | Needs judgment about which results are official |
| Fetching pages | `claude-haiku-5-5` + web fetch | Mechanical; cheapest model that supports web fetch |
| Extracting facts with quotes | `claude-haiku-5-5`, structured output | Simple extraction; quotes are checked by code anyway |

No other search provider is required. Both tools are Anthropic server tools (documented at
platform.claude.com/docs › web search tool / web fetch tool). Tool versions were chosen from the
docs as of this phase: `web_search_20260209` and `web_fetch_20260309` with `allowed_callers:
["direct"]`, which disables dynamic filtering (code execution). That keeps search results visible to
our server (needed to check leads against real results) and keeps the tools ZDR-eligible. Set
`RESEARCH_DYNAMIC_FILTERING=true` to let the search model filter results in code instead.

Web search must be enabled for the organization in the Claude Console. If it isn't, the API
returns an error, the session stops after the first task, and the UI says research failed.

## Cost controls

Catalog first, then targeted research. In order, before any paid call:

1. The verified catalog is searched (free). If it already gives `RESEARCH_SKIP_WHEN_MATCHES`
   current matches (default 25), standard research doesn't run and the student is told why.
2. Topics researched within `RESEARCH_COVERAGE_DAYS` (default 30) are not searched again. A topic is
   a hash of the category, goal (university, state, field or theme, student stage) and award year,
   never a student. The freed search budget goes to topics not yet covered.
3. Lead pages verified within `RESEARCH_REVERIFY_DAYS` are reused instead of fetched.
4. The visitor's and the site's session limits are counted.
5. The global AI spend guard (`src/lib/ai/spend.ts`) reserves the session's worst-case cost
   against the daily and monthly budgets, counting other sessions still in flight. The session may
   spend at most what was reserved; the reservation is released and actual usage recorded when it ends.

| Control | Where | Default |
| --- | --- | --- |
| Live research on/off | `SCHOLARSHIP_RESEARCH_ENABLED` | off |
| Who can run it | `SCHOLARSHIP_RESEARCH_PUBLIC` | founder only |
| Deep mode | always founder-only | — |
| Monthly AI budget (all AI features) | `AI_MONTHLY_BUDGET_USD` | $10 |
| Daily AI budget | `AI_DAILY_BUDGET_USD` | $2 |
| AI requests per day, site-wide | `AI_MAX_REQUESTS_PER_DAY` | 400 |
| Output tokens per request | `AI_MAX_OUTPUT_TOKENS` | 4,000 |
| Searches / page fetches per session | `RESEARCH_{STANDARD,DEEP}_MAX_{SEARCHES,FETCHES}` | 5 / 8, deep 16 / 30 |
| Tokens per session | `RESEARCH_*_MAX_TOKENS` | 300K, deep 1.2M |
| Dollars per session (estimated) | `RESEARCH_*_MAX_COST_USD` | $0.40, deep $1.50 |
| Time per session | `RESEARCH_*_TIMEOUT_SECONDS` | 150 s, deep 600 s |
| Sessions per visitor | `RESEARCH_SESSIONS_PER_HOUR`, `RESEARCH_SESSIONS_PER_USER_PER_DAY` | 3 / hour, 2 / day |
| Sessions per day, site-wide | `RESEARCH_GLOBAL_SESSIONS_PER_DAY` | 20 |
| Kill switches | `RESEARCH_EMERGENCY_STOP` (research), `AI_EMERGENCY_STOP` (all AI) | off |

Each call's worst-case cost is checked before it starts (`ResearchBudget.allow`), and actual usage
from `response.usage` (tokens, cache tokens, `server_tool_use.web_search_requests`) is recorded after.
Prices are in `config.ts › PRICES` (unknown models are priced high). Usage is persisted (Supabase
`research_usage`, or the local file store) with the feature that spent it, so monthly totals survive
restarts and are shared between instances. In-flight reservations are per instance, so set a
spend limit in the Claude Console as the final backstop. Visitor and site session counters are in
memory per instance. When a limit is reached, students still get the verified catalog matches and
every non-AI feature, with an honest note; nothing is generated in place of research.

Malformed limit values fall back to the conservative defaults rather than widening spend.

## Privacy

Sent to Anthropic for research: graduation year (as "class of 2027"), award year, state name,
whether homeschooled, intended field (scrubbed of contact-like text), concept themes derived from
activities (for example "leadership", "speech and debate"), and college names. Never sent: name,
email, phone, address, school or co-op names, activity names, GPA, test scores, citizenship,
financial need or first-generation status (need and first-generation only add a search *topic*
when the student said yes, not the fact about them). The planner tests assert this.

The research catalog stores program facts, the official URL, short evidence quotes and
verification metadata, with no student data. `research_usage` stores counts and cost only.
Student profiles stay in `student_discovery` (RLS, owner-only) or the browser.

## Security

- Web content is untrusted. Prompts tell both models to ignore instructions in pages; the server
  never executes page content; every model output is schema-validated; facts must match the page
  text the server itself received, so a prompt-injected page can't make up facts that aren't on it.
- No custom URL fetcher: page retrieval is Anthropic's web fetch tool, which blocks private
  addresses and only fetches URLs present in the conversation. URLs shown to users must be https,
  public hostnames (no IPs, ports, credentials, punycode or link shorteners).
- Keys stay server-side; the client receives no provider data except verified records and, for the
  founder only, the research report.
- `/api/research/*` routes 404 for non-founders (re-verify also accepts `CRON_SECRET`).

## Re-verification

`POST /api/research/reverify` (founder or `Authorization: Bearer $CRON_SECRET`; Vercel Cron's GET
also works) re-fetches, bypassing the fetch cache, records that are older than
`RESEARCH_REVERIFY_DAYS`, within 3 weeks of their deadline and a week old, past their deadline, or
flagged as broken. Missing programs become `unverified`, closed ones `closed`, unreachable pages are
flagged `broken_link`. It uses standard-mode limits and the daily cutoff. No schedule is configured
in the repository; add one only after approving the spend.

## Testing

- `src/lib/research/research.test.ts`: planner privacy and categories, evidence matching, URL
  safety, validation rules, status assignment, budget and daily cutoff, provider request shape
  (tool config, minimal brief), pause_turn, search and fetch errors, the full engine with a mocked
  client (streaming partial results, dedupe, catalog reuse, cancellation, provider failure, cost
  limit, timeout), catalog persistence, re-verification selection, application readiness.
- `e2e/research.e2e.mjs` with `e2e/mock-anthropic.mjs`: the real SDK and UI against a local mock of
  the Messages API (fictional pages on example.edu/example.org).

These prove the plumbing and the verification rules. They do **not** prove that live research finds
real scholarships; only a run with a real key does. See FOUNDER_TESTING.md › Live research.

## Known limitations

- Page text comes from web fetch, which may serve a cached copy; validation relies on the dates the
  page states, and re-verification bypasses the cache.
- JavaScript-rendered pages and pages that block automated access can't be verified; they count as
  "could not verify".
- Quote matching is literal after normalization. A correct fact phrased differently on the page is
  marked unknown rather than accepted.
- The in-memory rate limiter and daily ledger are per instance without Supabase.
- On read-only serverless disks the file catalog can't persist; configure Supabase for a shared
  catalog in production.
- Source classification by domain is heuristic and only used for ordering and labels; validation
  never depends on it except to reject known directories.
