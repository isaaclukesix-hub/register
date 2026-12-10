# ScholarForge

**Find scholarships made for you.** Free, personalized scholarship discovery for high school
students, plus tools to organize applications, transcripts and résumés.

- **Discovery** (`/discover`, no account): an adaptive questionnaire, a staged search over verified
  scholarship records, and ranked results that explain why each one matches. See
  [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for the matching method and data rules.
- **Applications** (`/app/scholarships`): saved scholarships, a per-application workspace with an
  official vs. suggested checklist, essays, recommenders, notes and linked documents.
- **Founder testing** (`/founder`): see [docs/FOUNDER_TESTING.md](./docs/FOUNDER_TESTING.md).
- **Motion system**: see [docs/MOTION.md](./docs/MOTION.md).

> The verified scholarship catalog ships **empty**: official scholarship sites could not be reached
> from the build environment, so no record could be verified, and none were invented. Add records
> through the founder curation tool or by appending verified entries to
> `src/data/scholarships/verified.json`. Until then, discovery honestly reports that no verified
> scholarships are connected.

The workspace is a Next.js App Router application with a marketing site, a dashboard,
a split-screen transcript builder with a tested GPA engine, a résumé builder with drag-and-drop
sections and multiple versions, an achievement profile, a server-side AI writing assistant, and
server-rendered PDF export.

## Quick start

```bash
cd scholarforge
npm install
cp .env.example .env.local   # optional; every variable is optional
npm run dev                  # http://localhost:3000
```

With no environment variables set, the app runs in **local workspace mode**: there is no sign-up,
and all data is stored in the browser's `localStorage`. New users get a two-step onboarding
(choose a transcript or résumé, enter the student's name) and a dashboard checklist.

**Sample workspace.** `/demo` opens the app with a fictional student (Avery Morgan, Maple Hollow
Academy) in every mode, including when accounts are required. The sample lives in the tab's
`sessionStorage`, never mixes with a real workspace and is never sent to the database; leaving it
(`/demo/exit`) clears it. In account mode, visitors in the sample can export PDFs (rate-limited
per IP) but the AI assistant and file import require an account.

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` | ESLint (Next core-web-vitals + TypeScript) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit tests (GPA engine, import, review, questionnaire, matching, checklists, entitlements, founder access) |
| `node e2e/discover.e2e.mjs [url]` | Browser journey for discovery and applications (needs a running build; uses fictional fixtures) |
| `node e2e/responsive.e2e.mjs [url]` | Horizontal-overflow check at 320–1920 px |
| `supabase/tests/run.sh` | Applies the migrations to a scratch PostgreSQL database and runs the RLS tests |

## Architecture

```
src/
  app/
    (marketing)/        Landing, templates, resources, privacy, terms
    (auth)/             Sign in, sign up, reset and update password
    auth/callback/      Supabase code exchange (email links, OAuth)
    app/                Authenticated workspace (noindex)
      transcripts/[id]  Transcript editor     resumes/[id]  Résumé editor
      records, activities, achievements, assistant, templates, settings
    api/ai              AI assistant (server only, Zod-validated, structured output)
    api/pdf             PDF rendering with Puppeteer
    api/import          PDF transcript text extraction for import
  components/
    documents/          Pure TranscriptDocument / ResumeDocument + Paper (US Letter preview)
    editors/            Editor chrome, transcript panels, résumé panels, import dialog
    app/, marketing/, ui/, auth/, brand/
  lib/
    gpa/                Grading scales and the GPA engine (+ tests)
    documents/          Templates, shared print stylesheet, rule-based review (+ tests)
    data/               Types, factories, sample data, stores (local + Supabase), workspace context
    import/             CSV and PDF-text transcript parsers (+ tests)
    ai/, pdf/, supabase/
supabase/migrations/    Schema, RLS policies and account-deletion function
```

**One renderer, three outputs.** `TranscriptDocument` and `ResumeDocument` are pure React
components styled by a single stylesheet (`lib/documents/styles.ts`, point-based units). The live
preview, the template gallery and the PDF route all render the same components, so exports match
the preview. The preview shows where pages will break.

**Persistence.** `WorkspaceProvider` keeps the workspace in memory, records each change, and saves
after 700 ms of inactivity (with a save-state indicator, retry on failure, and a synchronous save
on page unload in local mode). `LocalStore` writes to `localStorage`; `SupabaseStore` writes to
normalized tables. Editors keep an undo/redo history (⌘Z / ⇧⌘Z) and named version snapshots.

**GPA engine** (`lib/gpa/engine.ts`). Configurable scale (A+…F presets, 4.0/simple/7-point, or
custom), level weights (Honors, AP, IB, dual enrollment, college prep), optional weighted cap,
and explicit policies for failing grades, incompletes, pass/fail, in-progress courses and
precision. It produces weighted, unweighted, cumulative, per-year, per-semester and per-subject
GPAs, credit totals, and graduation-requirement progress, and lists every course it excluded and
why. The active policy is printed on the transcript.

## Supabase setup (accounts and cloud storage)

1. Create a Supabase project.
2. Run the files in `supabase/migrations/` in order in the SQL editor (or `supabase db push`).
   It creates `profiles`, `schools`, `transcripts`, `academic_terms`, `transcript_courses`,
   `resumes`, `resume_sections`, `achievements`, `goals`, `templates`, `document_versions` and
   `activity_log`, enables row-level security on every table with owner-only policies, adds a
   trigger that stops child rows from pointing at another user's document, and defines
   `delete_own_account()` for in-app account deletion. `0002_hardening.sql` adds checks that a
   transcript's school and a course's year belong to the same user and document, size limits on
   logos and JSON columns, and caps version history at 30 per document.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. In Auth > URL configuration, add `https://YOUR_DOMAIN/auth/callback` as a redirect URL and set
   the site URL.
5. Optional Google sign-in: enable the Google provider in Supabase and set
   `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH=true`.

When Supabase is configured, `/app` requires sign-in (enforced by `middleware.ts`) except for the
sample workspace, and the AI and import routes require a signed-in user.

## AI assistant

Set `ANTHROPIC_API_KEY` (server-side only). The route uses `claude-sonnet-5-5` by default
(override with `ANTHROPIC_MODEL`); short extraction tasks use `claude-haiku-5-5`
(`AI_EXTRACTION_MODEL`). Every AI call goes through one spend guard with a monthly budget ($10 by
default), a daily budget, a site-wide request limit and an emergency stop; see
[docs/COSTS_AND_GROWTH.md](docs/COSTS_AND_GROWTH.md). Structured outputs validated with Zod, low effort for fast
responses and `max_tokens` headroom for the model's reasoning. There is no retry on another
model: if the model declines a request (`stop_reason: "refusal"`) the user is told so, and a
truncated answer is reported rather than shown.

Integrity rules are in the system prompt: the assistant may only rephrase what the student wrote,
must not add awards, roles, numbers or credentials, and asks for missing facts instead of
inventing them. Every suggestion must be accepted, rejected or regenerated by the user. Only the
text being edited is sent (the structure review sends section headings and entries, never contact
details). Without a key, the UI shows a setup notice; the built-in discovery questions and all
rule-based checks still work. Rate limits (12 requests/minute and 60/day per
user) are kept in memory per server instance; see "Security" below.

## Live scholarship research

When `SCHOLARSHIP_RESEARCH_ENABLED=true` and `ANTHROPIC_API_KEY` is set, discovery shows verified
catalog results immediately and then researches the web live: it plans searches from the student's
profile (minimal, non-identifying facts only), uses Claude's server-side web search to find leads,
fetches each official page with web fetch, extracts facts with quotes, and keeps a fact only if its
quote appears on the fetched page. Results stream in as they are verified; unconfirmed deadlines go to
a separate browse list. Verified facts are stored in a shared catalog and reused.

It is catalog-first: research is skipped when the verified catalog already gives enough current
matches, topics searched recently aren't searched again, and recently verified pages are reused.
Spending is bounded per session (searches, page fetches, tokens, dollars, time), per visitor and
site-wide (sessions per day), and by the shared monthly and daily AI budgets, all configurable in
`.env.example`. Live research
is founder-only until `SCHOLARSHIP_RESEARCH_PUBLIC=true`. Details: [docs/RESEARCH.md](docs/RESEARCH.md).
Founder test steps: [docs/FOUNDER_TESTING.md](docs/FOUNDER_TESTING.md#live-research).

## PDF export

`POST /api/pdf` renders the document to static HTML with embedded fonts and prints it with
Puppeteer at US Letter with the document's margins. Text is selectable, there is no watermark or
app chrome, and filenames are descriptive (`Morgan_Avery_Transcript_2027.pdf`,
`Morgan_Avery_Resume_College.pdf`; drafts get `_Draft`).

- **Local/containers:** set `CHROMIUM_EXECUTABLE_PATH`, or install Chromium at a standard path.
- **Vercel/AWS Lambda:** leave it empty; `@sparticuz/chromium` is used. `next.config.ts` keeps
  Puppeteer out of the bundle and ships `public/fonts` and the Chromium archive with the function;
  `vercel.json` gives it 1769 MB of memory and a 60 s limit.
- **No Chromium:** the route returns 503 and the editor falls back to the browser print dialog,
  printing only the document at the same size and margins.

## Deployment (Vercel)

1. Import the repository and set **Root Directory** to `scholarforge`. Framework: Next.js; Node 20+.
2. Add the environment variables below (Production and Preview).
3. Run the Supabase migrations and add `https://YOUR_DOMAIN/auth/callback` to Supabase's redirect URLs.
4. Deploy, then check `GET /api/pdf` (`{"available":true}`) and `GET /api/ai` (`{"configured":true}`).

| Variable | Required | Exposed to browser | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Yes in production | Yes | Canonical origin for metadata, sitemap and robots |
| `NEXT_PUBLIC_SUPABASE_URL` | For accounts | Yes | Supabase project URL (also added to the CSP `connect-src`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | For accounts | Yes | Supabase anon key; data access is governed by RLS |
| `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH` | No | Yes | `true` shows Google sign-in (enable the provider in Supabase too) |
| `ANTHROPIC_API_KEY` | For the assistant | **No** | Server-side only. Never prefix with `NEXT_PUBLIC_` |
| `ANTHROPIC_MODEL` | No | No | Model override; default `claude-opus-5-5` |
| `CHROMIUM_EXECUTABLE_PATH` | No | No | Leave empty on Vercel; set for Docker/VMs |
| `FOUNDER_ACCESS_CODE` | No | **No** | 12+ character secret that unlocks founder testing at `/founder`. Unset = founder mode off |
| `PREMIUM_ENFORCED` | No | No | Leave unset. `true` would restrict premium tools to paying users; no payment provider is integrated |

Without the Supabase variables the deployment runs in local workspace mode (no accounts; data
stays in each visitor's browser). Do not collect real student data in production until the items
in COMPLIANCE.md are resolved.

## Security

- **Data isolation:** every table has row-level security with owner-only policies; triggers stop
  rows from referencing another user's records. `supabase/tests/rls_test.sql` checks cross-user
  reads, writes and links, anonymous access, size limits and account deletion.
- **Routes:** request bodies are validated with Zod. `/api/ai` and `/api/import` require a signed-in
  user when accounts are on. `/api/pdf` validates the values that reach CSS or URLs (accent colour,
  logo data URL, margins), runs Chromium with JavaScript disabled and blocks every network request
  from the page.
- **Rate limits:** AI 12/min and 200/day per user; PDF 20/min per user (8/min per IP for the
  sample); import 10/min. They are in-memory per instance, which blunts abuse but is not a global
  quota; back `src/lib/server/rate-limit.ts` with a shared store (for example Upstash Redis) if
  you need hard limits.
- **Headers:** CSP, HSTS (production), `X-Frame-Options: DENY`, `nosniff`, a strict referrer
  policy, and `noindex` on `/app`. The CSP allows inline scripts because Next.js injects them;
  a nonce-based policy is a possible next step.
- **Student data and AI:** only the text being edited (or, for the structure review, the résumé's
  headings and entries) is sent to the model, never contact details. There is no fallback model
  or automatic retry after a refusal.

## Privacy and compliance

See [COMPLIANCE.md](./COMPLIANCE.md) for what still needs legal review before collecting student
data in production. The Privacy and Terms pages are drafts.
