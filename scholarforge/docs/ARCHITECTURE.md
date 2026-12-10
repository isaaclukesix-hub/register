# Architecture and decisions

ScholarForge has two products in one app: **scholarship discovery** (free, no account needed) and
the **workspace** (applications, transcripts, résumés). Domain logic is plain TypeScript with Zod
schemas and pure functions; React components consume it.

```
src/lib/scholarships/   Discovery domain
  schema.ts             Zod schemas: student profile, scholarship record, application, feedback
  concepts.ts           Concept graph and profile → concept evidence
  eligibility.ts        Rule checks: met / unmet / unknown per rule
  ranking.ts            Scoring, bands, reasons, effort, sorting
  freshness.ts          Deadline state and stale-source detection
  dedupe.ts             Duplicate detection across providers
  providers.ts          Provider interface, catalog and curated providers, staged discovery runner
  checklist.ts          Application checklist and status state machine
  entitlements.ts       Free / premium / founder plans and feature gates
  handoff.ts            Merges anonymous discovery results into a workspace
src/lib/onboarding/     Adaptive questionnaire engine and natural-language extraction (rules)
src/lib/motion/         Motion tokens (see MOTION.md)
src/lib/server/         Founder access, rate limiting
src/app/discover        Questionnaire → discovery → results (no account)
src/app/app/scholarships          Saved scholarships and applications
src/app/app/scholarships/[id]     Application workspace
src/app/app/founder     Founder testing tools (feedback, curation)
src/app/api/scholarships/search          NDJSON stream of real discovery stages
src/app/api/scholarships/extract-record  Founder-only AI draft of a record from pasted page text
src/app/api/profile/extract              Activity extraction from the student's own words
```

## Decisions

1. **No fabricated data.** The shipped catalog (`src/data/scholarships/verified.json`) is empty
   because official scholarship sites could not be reached from the build environment, so no record
   could be verified. Rather than ship plausible-looking but unverified listings, results say
   plainly when nothing verified matches. Fictional records exist only in tests (`example.org`) and
   in the homepage demo, which is labelled as fictional.
2. **Every record carries provenance.** A scholarship needs at least one https source with a
   `checkedAt` date and a `verifiedBy` of `curator` or `provider`. Records older than 120 days are
   flagged as stale; closed deadlines are excluded from results with a stated reason.
3. **AI is never the authority.** AI drafts (activity extraction, record extraction) are validated
   with Zod and shown to a person to confirm. Activity extraction always falls back to deterministic
   rules. Page text pasted for record extraction is treated as untrusted and the prompt instructs the
   model to ignore instructions inside it. Only the text the student typed is sent, never their
   profile, name or contact details.
4. **Sensitive attributes are never inferred.** Financial need and first-generation status are
   only used when the student answers those optional questions.
5. **Discovery works without an account.** Answers live in memory; "Save on this device" writes
   them to localStorage. Saving to a workspace is an explicit handoff through sessionStorage.
6. **Applications snapshot the record.** An application stores the scholarship as it was when
   saved, so the checklist still makes sense if the source changes or disappears.
7. **Payments are off.** `resolvePlan` gives everyone premium features unless
   `PREMIUM_ENFORCED=true`; no payment provider is integrated. Founder mode is a signed cookie.
8. **Additive migrations only.** `0003_scholarship_discovery.sql` adds one owner-only table
   (`student_discovery`, JSON document validated by the app) with RLS; nothing is altered or dropped.

## Matching methodology

1. **Profile → concepts.** Each activity maps to concepts by category (a debate activity →
   speech and debate, public speaking) and by keywords in its name, role and details. Leadership
   roles and founded activities add leadership and entrepreneurship. Majors, interests, a high GPA,
   and answered need/first-generation questions add their concepts. Each piece of evidence keeps
   the reason ("Started Finance club").
2. **Concept graph.** Related concepts receive a share of the weight (×0.7 of the edge strength;
   one hop). Example: a finance club reaches entrepreneurship, business, economics, financial
   literacy, leadership and community education.
3. **Eligibility.** Grade level (from graduation year, with an August rollover), citizenship,
   state, university, minimum GPA (weighted GPAs are treated as unknown against unweighted rules)
   and financial need are each checked as met, unmet or unknown. Anything unmet makes a record
   ineligible; conditions the system cannot check are listed under "to confirm".
4. **Score.** 70% concept fit against the program's stated focus, 20% certainty (how many rules
   were confirmed rather than unknown), 10% the student's preferences (award size, essays,
   renewable). Bands: strong ≥ 65, good ≥ 40, otherwise possible. The score is relevance, not a
   probability of winning, and the UI says so.
5. **Reasons.** Up to three concept matches with their evidence plus confirmed eligibility rules are
   shown with every result.

## Scholarship sources

| Provider | Status |
| --- | --- |
| Verified catalog (`verified.json`) | Wired in; currently empty (see decision 1) |
| Curated records | Founder adds records from official pages at `/app/founder`; used by discovery on that device |
| Research catalog | Programs verified by earlier live research sessions (Supabase `scholarship_catalog`, or a local file) |
| Live research | Claude web search + web fetch, verified against the official page; see [RESEARCH.md](RESEARCH.md) |
| Other external APIs | None. Adding one means implementing `ScholarshipProvider` and passing records through `validateRecords`, which enforces the schema and provenance |

Providers run in parallel with an 8 second timeout each; a failing provider is reported as a
source status and does not fail the search.

## Testing

- `npm test`: domain and route-adjacent units (GPA, import, review, questionnaire branching,
  extraction, eligibility, ranking, freshness, dedupe, provider failure and timeout, checklist and
  state machine, entitlements, handoff, founder access).
- `supabase/tests/run.sh`: migrations plus RLS isolation tests, including `student_discovery`.
- `e2e/discover.e2e.mjs`: browser journey (keyboard-only, back navigation, branching, natural
  language confirmation, empty results, API failure, slow network and cancel, mobile with reduced
  motion, save → application → checklist persistence, founder lock).
- `e2e/responsive.e2e.mjs`: horizontal overflow at 320–1920 px.
- `src/lib/research/research.test.ts` and `e2e/research.e2e.mjs` (against `e2e/mock-anthropic.mjs`):
  live research pipeline and UI with mocked provider responses. See RESEARCH.md › Testing.
