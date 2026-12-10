/**
 * A local stand-in for the Claude Messages API, for browser tests only.
 * It returns fictional search results, a fictional official page and a
 * structured reading of it, in the documented response shapes, so the real
 * SDK and the whole research pipeline run end to end without a key.
 *
 * It proves the plumbing (streaming, verification, ranking, UI), NOT that
 * live discovery works against the real web. Never point production at it.
 *
 *   node e2e/mock-anthropic.mjs 4599
 *   ANTHROPIC_BASE_URL=http://127.0.0.1:4599 ANTHROPIC_API_KEY=mock SCHOLARSHIP_RESEARCH_ENABLED=true ... npm run start
 */
import http from "node:http";

const PORT = Number(process.argv[2] ?? 4599);
const DELAY = Number(process.env.MOCK_DELAY_MS ?? 250);

const PAGES = {
  "https://www.example.edu/scholarships/freshman": `Freshman Scholarships, Example State University (fictional test page)
The Example Scholars Award is awarded to incoming first-year students for the 2027-2028 academic year.
Award: $4,000 per year.
The deadline is March 15, 2027.
Required: a short essay and a resume.`,
  "https://www.example.org/foundation/leadership": `Example Community Foundation (fictional test page)
The Example Youth Leadership Scholarship supports high school seniors who lead service projects.
Award: $1,500.
Applications are due February 20, 2027.
Open to residents of Ohio.`,
  "https://www.example.org/foundation/archive": `Example Archive Prize (fictional test page)
The Example Archive Prize was awarded in 2024. The 2024 deadline was April 1, 2024.`,
};

const extraction = {
  "https://www.example.edu/scholarships/freshman": [
    {
      name: "Example Scholars Award", nameQuote: "The Example Scholars Award is awarded to incoming first-year students", sponsor: "Example State University",
      amountText: "$4,000 per year", amountMinUSD: 4000, amountMaxUSD: 4000, amountQuote: "Award: $4,000 per year.", renewable: null,
      deadlineText: "March 15, 2027", deadlineDate: "2027-03-15", deadlineQuote: "The deadline is March 15, 2027.", rolling: false,
      opensDate: null, opensQuote: null, academicYear: "2027-2028", academicYearQuote: "for the 2027-2028 academic year",
      gradeLevels: ["grade_12"], gradeQuote: "incoming first-year students", citizenship: [], citizenshipQuote: null, states: [], statesQuote: null,
      universities: [], universitiesQuote: null, minGpa: null, minGpaScale: null, gpaQuote: null, financialNeed: "not_mentioned", needQuote: null,
      otherEligibility: [], requirements: [{ kind: "essay", label: "Short essay" }, { kind: "resume", label: "Résumé" }], applicationUrl: null,
      applicationFeeRequired: false, focus: ["academic_excellence"], scope: "university",
    },
  ],
  "https://www.example.org/foundation/leadership": [
    {
      name: "Example Youth Leadership Scholarship", nameQuote: "The Example Youth Leadership Scholarship supports high school seniors", sponsor: "Example Community Foundation",
      amountText: "$1,500", amountMinUSD: 1500, amountMaxUSD: 1500, amountQuote: "Award: $1,500.", renewable: null,
      deadlineText: "February 20, 2027", deadlineDate: "2027-02-20", deadlineQuote: "Applications are due February 20, 2027.", rolling: false,
      opensDate: null, opensQuote: null, academicYear: null, academicYearQuote: null,
      gradeLevels: ["grade_12"], gradeQuote: "supports high school seniors", citizenship: [], citizenshipQuote: null, states: ["OH"], statesQuote: "Open to residents of Ohio.",
      universities: [], universitiesQuote: null, minGpa: null, minGpaScale: null, gpaQuote: null, financialNeed: "not_mentioned", needQuote: null,
      otherEligibility: [], requirements: [{ kind: "essay", label: "Essay" }], applicationUrl: null,
      applicationFeeRequired: false, focus: ["leadership", "service"], scope: "state",
    },
  ],
  "https://www.example.org/foundation/archive": [
    {
      name: "Example Archive Prize", nameQuote: "The Example Archive Prize was awarded in 2024.", sponsor: "Example Community Foundation",
      amountText: null, amountMinUSD: null, amountMaxUSD: null, amountQuote: null, renewable: null,
      deadlineText: "April 1, 2024", deadlineDate: "2024-04-01", deadlineQuote: "The 2024 deadline was April 1, 2024.", rolling: false,
      opensDate: null, opensQuote: null, academicYear: null, academicYearQuote: null, gradeLevels: [], gradeQuote: null, citizenship: [], citizenshipQuote: null,
      states: [], statesQuote: null, universities: [], universitiesQuote: null, minGpa: null, minGpaScale: null, gpaQuote: null, financialNeed: "not_mentioned", needQuote: null,
      otherEligibility: [], requirements: [], applicationUrl: null, applicationFeeRequired: false, focus: [], scope: "national",
    },
  ],
};

let searchCount = 0;
const usage = (extra = {}) => ({ input_tokens: 1800, output_tokens: 250, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, ...extra });
const message = (content, extra = {}) => ({ id: `msg_mock_${Date.now()}`, type: "message", role: "assistant", model: "mock", content, stop_reason: "end_turn", stop_sequence: null, usage: usage(extra) });

function respond(body) {
  const tools = body.tools ?? [];
  if (tools.some((t) => t.name === "web_search")) {
    const n = searchCount++;
    const leads = n === 0
      ? [{ name: "Example Scholars Award", sponsor: "Example State University", url: "https://www.example.edu/scholarships/freshman", why: "University merit award" }]
      : n === 1
        ? [
            { name: "Example Youth Leadership Scholarship", sponsor: "Example Community Foundation", url: "https://www.example.org/foundation/leadership", why: "Leadership" },
            { name: "Example Archive Prize", sponsor: "Example Community Foundation", url: "https://www.example.org/foundation/archive", why: "Old" },
            { name: "Directory listing", sponsor: "x", url: "https://www.fastweb.com/college-scholarships/x", why: "lead only" },
          ]
        : [];
    const urls = leads.map((l) => l.url);
    return message(
      [
        { type: "server_tool_use", id: `srvtoolu_${n}`, name: "web_search", input: { query: `fictional query ${n}` }, caller: { type: "direct" } },
        { type: "web_search_tool_result", tool_use_id: `srvtoolu_${n}`, caller: { type: "direct" }, content: urls.map((url) => ({ type: "web_search_result", url, title: "Fictional", encrypted_content: "mock", page_age: null })) },
        { type: "text", text: JSON.stringify({ candidates: leads }), citations: null },
      ],
      { server_tool_use: { web_search_requests: 1, web_fetch_requests: 0 } },
    );
  }
  if (tools.some((t) => t.name === "web_fetch")) {
    const url = String(body.messages?.[0]?.content ?? "").replace("Fetch this page: ", "").trim();
    const text = PAGES[url];
    const content = text
      ? { type: "web_fetch_result", url, retrieved_at: new Date().toISOString(), content: { type: "document", source: { type: "text", media_type: "text/plain", data: text }, title: "Fictional", citations: null } }
      : { type: "web_fetch_tool_result_error", error_code: "url_not_accessible" };
    return message(
      [
        { type: "server_tool_use", id: "srvtoolu_f", name: "web_fetch", input: { url }, caller: { type: "direct" } },
        { type: "web_fetch_tool_result", tool_use_id: "srvtoolu_f", caller: { type: "direct" }, content },
        { type: "text", text: "DONE", citations: null },
      ],
      { server_tool_use: { web_search_requests: 0, web_fetch_requests: 1 } },
    );
  }
  // Structured extraction: find which page is in the prompt.
  const prompt = JSON.stringify(body.messages);
  const url = Object.keys(PAGES).find((u) => prompt.includes(u));
  const programs = extraction[url] ?? [];
  const pageKind = url?.includes("archive") ? "expired_or_archived" : "single_program";
  return message([{ type: "text", text: JSON.stringify({ pageKind, programs }), citations: null }]);
}

http
  .createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      if (req.method !== "POST" || !req.url.startsWith("/v1/messages")) {
        res.writeHead(404).end();
        return;
      }
      const body = JSON.parse(raw || "{}");
      setTimeout(() => {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(respond(body)));
      }, DELAY);
    });
  })
  .listen(PORT, "127.0.0.1", () => console.log(`mock Messages API on http://127.0.0.1:${PORT}`));
