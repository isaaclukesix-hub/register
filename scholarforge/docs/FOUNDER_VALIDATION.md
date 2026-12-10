# Founder validation runbook

Goal: prove ScholarForge finds real, current scholarships worth applying to, at a known cost, and
carry one through to a submitted application. Everything runs on your own computer. Your API key
and your profile never leave it, except the minimal research brief sent to Anthropic (below).

Budget: $10 a month, $2 a day (the defaults). Don't raise them for this.

## 1. Configure (once)

In the Claude Console (console.anthropic.com):

1. Create an API key.
2. Enable web search for your organization (privacy / web search setting).
3. Set a monthly spend limit of $10 or less. This is the backstop behind the app's own budget.

In the `scholarforge` folder, create `.env.local` yourself in an editor (it's gitignored; never
paste it into chat, an issue or a commit):

```
ANTHROPIC_API_KEY=<your key>
SCHOLARSHIP_RESEARCH_ENABLED=true
FOUNDER_ACCESS_CODE=<12+ random characters>
AI_MONTHLY_BUDGET_USD=10
AI_DAILY_BUDGET_USD=2
```

Leave `SCHOLARSHIP_RESEARCH_PUBLIC` unset, so only your unlocked browser can trigger paid research.

Check it (free, no billed calls; the key is never printed):

```
node scripts/preflight.mjs
```

## 2. Fictional live session

```
npm install
npm run build
npm run start
```

In a second terminal:

```
FOUNDER_ACCESS_CODE=<same code> node scripts/live-research-check.mjs http://localhost:3000
```

This uses a fictional Texas senior applying to Texas A&M and Baylor. It prints every activity, each
program with award, deadline, eligibility found on the page, official page, application link and the
quotes that prove them, then the cost and reuse counts. The full report is saved under `.data/`.

What success looks like: the session finishes (no `web_search_disabled` or authentication error),
the cost is under $0.40, and at least some programs are verified with quotes. Then open three of the
official pages yourself and check them against the rubric below.

### Repeat search (reuse test)

Run the same command again. Expected: "Topics reused" equals the number of topics the first run
searched, few or no new searches, and a lower cost. The verified programs from the first run appear
again without being fetched. Then check `/app/founder` › Operating costs: two research sessions and
the month's spend.

## 3. Your real profile (private)

1. Open http://localhost:3000/founder and enter your access code. This unlocks live research for
   your browser only.
2. Open http://localhost:3000/discover. Turn on "Save on this device" (top right) if you want your
   answers kept in this browser; otherwise they stay only in this tab.
3. Answer the questions: graduation year, school type, GPA, state, colleges (with status), intended
   majors, activities (roles, leadership, years), employment, community service, awards, and the
   optional financial need and first-generation questions.
4. Results appear from the catalog first, then live research streams in.

What is sent to Anthropic for research: your stage and award year, state, homeschool yes/no,
intended fields, the names of your colleges, and general themes derived from your activities (for
example "financial literacy", "debate"). Never your name, contact details, address, school name,
activity or organization names, GPA or scores. If you type a free-text description of your
activities, that text is sent to the low-cost model to structure it; skip that box if you'd rather not.

## 4. Judge quality, not quantity

For each recommendation, open the official page and label it in the detail panel:

| Check | Pass when |
| --- | --- |
| Official source | The page is the sponsor's own site (university, foundation, agency), not a directory |
| Current | The award year is the one you'll start college in; the page isn't an archive |
| Deadline | Matches the page exactly, and you can still make it |
| Eligibility | You meet every stated requirement (grade, state, GPA, school, major, citizenship) |
| Application link | Opens the real application or portal, and it doesn't charge a fee |
| Worth it | Award size justifies the effort (essays, recommendations, interview) |
| New to you | You wouldn't have found it on your own |

Labels: Excellent match, Useful, Irrelevant, Incorrect eligibility, Expired, Broken link, Previously
unknown, and later Applied / Awarded. The best signal is how many are Excellent or Useful and pass
every check, not the total count.

## 5. From match to application

1. Save the strongest matches (bookmark icon). Saving is free and needs no account.
2. Choose "Plan this application" in a scholarship's detail panel. It opens in your workspace with the
   official requirements as a checklist, plus suggested steps.
3. In `/app/scholarships`, applications are ordered by deadline. Open one to see what you already
   have ("What you already have"), what's missing, and the official "Where to apply" link.
4. Prepare documents in the workspace: résumé builder (PDF export), transcript builder, academic
   records. Check items off as you finish them.
5. Submit on the official site yourself. ScholarForge never submits anything. Then label it Applied,
   and Awarded if it comes through.

## 6. Record the result

From the live check output and `/app/founder`, write down:

- the cost of the first and second sessions, and the Console's billed amount for the day
- number of recommendations, how many passed every quality check, and how many were new to you
- whether the repeat run reused topics and pages
- any bug: what you did, what you expected, what happened (no personal details)
