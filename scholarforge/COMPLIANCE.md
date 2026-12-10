# Compliance review checklist

ScholarForge handles student education records and, potentially, data about children. The
product is built with privacy-protective defaults, but **nothing here is legal advice**, and the
items below need review by qualified counsel before launch.

## What the product already does

- Records are private by default. Every Supabase table has row-level security with owner-only
  policies; there is no public sharing feature.
- Sensitive transcript fields (date of birth, home address, student ID, student contact details)
  are optional and hidden on documents unless the user turns them on.
- Local workspace mode stores data only in the user's browser.
- Users can export all their data (JSON) and delete their account and every record in-app
  (`delete_own_account()`).
- The AI assistant runs server-side; API keys never reach the browser. Only the text being edited
  is sent, never names, contact details, grades or school information. The assistant is
  instructed never to invent accomplishments, and every suggestion requires explicit acceptance.
- Transcripts state who prepared them (student-generated, parent/home-school administrator, or
  school-issued) and carry a Draft label until marked Final. Signature lines are blank lines for
  handwritten signatures; the product never generates or reproduces signatures.
- The product makes no claims about accreditation, official status, or admissions outcomes.
- Imports never fabricate data: unparseable rows are flagged for the user to complete.
- `/app`, `/api` and auth pages are excluded from indexing (robots, `X-Robots-Tag`, metadata).

## Items that need review

1. **COPPA (US).** Users under 13 require verifiable parental consent before personal
   information is collected. Decide whether to restrict accounts to 13+, or implement a
   parent-managed account flow. The sign-up page currently notes that under-13 students need a
   parent or guardian to create the account; this is not a consent mechanism.
2. **FERPA (US).** FERPA governs schools that receive federal funding, not ScholarForge directly
   when families use it on their own. If schools adopt the product to issue records, a data
   processing agreement and "school official" designation will be needed.
3. **State student privacy laws** (e.g. California SOPIPA and CCPA/CPRA, New York Education Law
   2-d, Illinois SOPPA). Several apply to operators of services used for K-12 purposes regardless
   of who signs up. Review advertising, data sale, retention and breach-notification obligations.
4. **GDPR / UK GDPR** if offered outside the US: lawful basis, age of digital consent (13–16 by
   country), data processing agreements with Supabase, Anthropic and the host, and international
   transfer mechanisms.
5. **Subprocessors.** Document Supabase (database/auth), the hosting provider, and Anthropic (AI
   requests, only when the assistant is used). Confirm each provider's data retention and
   training policies and list them in the Privacy Policy.
6. **Privacy Policy and Terms.** `/privacy` and `/terms` are drafts written for this build and
   must be reviewed and completed (contact details, governing law, retention periods).
7. **Retention and backups.** Define how long deleted data persists in database backups and
   document it.
8. **Security.** Add a shared rate limiter for `/api/ai`, monitoring, and a vulnerability
   disclosure contact before launch.
9. **Accessibility.** The UI targets WCAG 2.1 AA (keyboard navigation, focus management, reduced
   motion, labelled controls), but no formal audit has been done.
10. **Scholarship discovery.** Anonymous discovery sends the student's answers to
    `/api/scholarships/search` for ranking; the server does not store them, but logs and hosting
    providers may record request metadata. Activity descriptions go to Anthropic only when an API key
    is configured. Optional questions (financial need, first-generation status) are sensitive:
    confirm the Privacy Policy describes them, and do not add analytics that capture answers.
11. **Scholarship data.** Listings must come from official sources and respect each site's terms.
    Do not scrape sites that prohibit it; prefer provider agreements or official feeds. Re-verify
    records on a schedule and remove ones that cannot be confirmed.
12. **Payments.** None are active. Before enabling `PREMIUM_ENFORCED` and a payment provider, add
    refund and cancellation terms, tax handling, and age-appropriate purchase flows (most users are
    minors).
