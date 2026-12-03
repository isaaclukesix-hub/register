# ScholarForge

High school transcripts and résumés for homeschool, private, public and co-op students.
*Your achievements. Your future.*

ScholarForge is a Next.js App Router application with a marketing site, a workspace dashboard,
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
and all data is stored in the browser's `localStorage`. Use *Explore with sample data* on the
dashboard to load a fictional student (Avery Morgan, Maple Hollow Academy).

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` | ESLint (Next core-web-vitals + TypeScript) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit tests (GPA engine, import parser, document review) |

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
2. Run `supabase/migrations/0001_scholarforge_schema.sql` in the SQL editor (or `supabase db push`).
   It creates `profiles`, `schools`, `transcripts`, `academic_terms`, `transcript_courses`,
   `resumes`, `resume_sections`, `achievements`, `goals`, `templates`, `document_versions` and
   `activity_log`, enables row-level security on every table with owner-only policies, adds a
   trigger that stops child rows from pointing at another user's document, and defines
   `delete_own_account()` for in-app account deletion.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. In Auth > URL configuration, add `https://YOUR_DOMAIN/auth/callback` as a redirect URL and set
   the site URL.
5. Optional Google sign-in: enable the Google provider in Supabase and set
   `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH=true`.

When Supabase is configured, `/app` requires sign-in (enforced by `middleware.ts`), and the AI and
PDF routes require a signed-in user.

## AI assistant

Set `ANTHROPIC_API_KEY` (server-side only). The route uses `claude-opus-5-5` by default
(override with `ANTHROPIC_MODEL`), structured outputs validated with Zod, low effort for fast
responses, and Anthropic's server-side refusal fallbacks (`fallbacks: "default"`), so a request
declined by the primary model's safety classifier is retried on a fallback model in the same call.

Integrity rules are in the system prompt: the assistant may only rephrase what the student wrote,
must not add awards, roles, numbers or credentials, and asks for missing facts instead of
inventing them. Every suggestion must be accepted, rejected or regenerated by the user. Only the
text being edited is sent (the structure review sends section headings and entries, never contact
details). Without a key, the UI shows a setup notice; the built-in discovery questions and all
rule-based checks still work. The in-memory rate limit (20 requests/minute) is per server
instance; use a shared store for multi-instance deployments.

## PDF export

`POST /api/pdf` renders the document to static HTML with embedded fonts and prints it with
Puppeteer at US Letter with the document's margins. Text is selectable, there is no watermark or
app chrome, and filenames are descriptive (`Morgan_Avery_Transcript_2027.pdf`,
`Morgan_Avery_Resume_College.pdf`; drafts get `_Draft`).

- **Local/containers:** set `CHROMIUM_EXECUTABLE_PATH`, or install Chromium at a standard path.
- **Vercel/AWS Lambda:** leave it empty; `@sparticuz/chromium` is used. `next.config.ts` keeps
  Puppeteer out of the bundle and ships `public/fonts` with the function. Allow at least 1 GB of
  memory and a 30–60 s timeout for the function.
- **No Chromium:** the route returns 503 and the editor falls back to the browser print dialog,
  printing only the document at the same size and margins.

## Deployment

1. Deploy the `scholarforge` directory (on Vercel, set the project root to `scholarforge`).
2. Set environment variables from `.env.example`.
3. Run the Supabase migration and configure auth redirect URLs.
4. Set `NEXT_PUBLIC_SITE_URL` to the production origin (metadata, sitemap, robots).

## Privacy and compliance

See [COMPLIANCE.md](./COMPLIANCE.md) for what still needs legal review before collecting student
data in production. The Privacy and Terms pages are drafts.
