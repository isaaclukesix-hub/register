import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { NextResponse } from "next/server";
import { aiRequestSchema, discoverResultSchema, reviewResultSchema, textResultSchema, type AiRequest } from "@/lib/ai/schema";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getServerUser } from "@/lib/supabase/server";
import { clientIp, limit, tooMany } from "@/lib/server/rate-limit";
import { DENY_TEXT, getSpendGuard, guardedCall, readAiLimits, worstCaseUSD } from "@/lib/ai/spend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Writing assistance uses the mid-priced model by default (ANTHROPIC_MODEL overrides it).
const MODEL = readAiLimits().writingModel;

const INTEGRITY = `Absolute rules:
- Never invent or imply facts that are not in the student's text: no new awards, titles, leadership roles, employers, numbers, hours, statistics, grades, results or credentials.
- Never inflate scope (for example "led" when the text says "helped", or "the team" becoming "a team of 20").
- If a stronger version would need a fact that is missing, keep the claim modest and ask for that fact in needsInfo instead.
- Keep the student's voice: plain, specific, honest. No buzzwords, no exaggeration.`;

const SYSTEM = `You are the writing assistant inside ScholarForge, a tool that helps high school students build résumés and academic records.
${INTEGRITY}
Write in US English. Résumé bullets start with a past-tense action verb (present tense for current roles), omit personal pronouns, and end without a period.`;

const TEXT_INSTRUCTIONS: Record<string, string> = {
  improve: "Improve this résumé text: tighten the wording and make the contribution and its result clearer, using only what it already says.",
  action_verbs: "Revise this résumé text so it leads with a precise, strong action verb that accurately describes what the student did.",
  shorten: "Shorten this résumé text while keeping every fact. Aim for roughly 60% of the original length.",
  clarity: "Rewrite this résumé text for clarity: simple structure, concrete words, easy to scan.",
  rewrite: "Rewrite this résumé text with a different structure, keeping every fact and adding none.",
};

function setupError() {
  return NextResponse.json(
    {
      error: "not_configured",
      message: "The AI assistant isn't set up on this server. Add ANTHROPIC_API_KEY to the environment to enable it.",
    },
    { status: 503 },
  );
}

export async function GET() {
  return NextResponse.json({ configured: Boolean(process.env.ANTHROPIC_API_KEY), model: MODEL });
}

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) return setupError();

  // In cloud mode, require a signed-in user so the endpoint isn't an open proxy.
  let who = `ip:${clientIp(req)}`;
  if (isSupabaseConfigured) {
    const user = await getServerUser();
    if (!user) return NextResponse.json({ error: "unauthorized", message: "Sign in to use the assistant." }, { status: 401 });
    who = `user:${user.id}`;
  }
  const minute = limit(`ai:m:${who}`, 12, 60_000);
  if (!minute.ok) return tooMany(minute.retryAfter);
  const day = limit(`ai:d:${who}`, 60, 86_400_000);
  if (!day.ok) return tooMany(day.retryAfter, "You've reached today's assistant limit. Try again tomorrow.");

  let body: AiRequest;
  try {
    body = aiRequestSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "bad_request", message: "The request was not understood." }, { status: 400 });
  }

  const client = new Anthropic();
  try {
    if (body.action === "review") {
      const result = await run(
        client,
        `Review the structure of this ${body.purpose} résumé outline. Suggest missing sections the student might add if they have relevant experience (phrase these as questions, never assume they do), better section order for the purpose, and clarity or consistency issues. Up to 6 items, most useful first.\n\n<outline>\n${body.outline}\n</outline>`,
        reviewResultSchema,
      );
      return NextResponse.json(result);
    }
    if (body.action === "discover") {
      const known = body.known.length ? `\nThey have already listed: ${body.known.join("; ")}.` : "";
      const result = await run(
        client,
        `Write 6 friendly, specific questions that help a high school student remember experiences they may have left off their résumé${body.focus ? `, focused on ${body.focus}` : ""}. Ask about things students commonly forget (informal jobs, family responsibilities, self-directed projects, roles within clubs, summer programs). Do not assume they did any of them.${known}`,
        discoverResultSchema,
      );
      return NextResponse.json(result);
    }
    const ctx = body.context ? `\nIt appears in: ${body.context}.` : "";
    const result = await run(client, `${TEXT_INSTRUCTIONS[body.action]}${ctx}\n\n<text>\n${body.text}\n</text>`, textResultSchema);
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}

class RefusedError extends Error {}
class TruncatedError extends Error {}
class BudgetError extends Error {}

/**
 * One structured call inside the AI spend guard. There is deliberately no retry
 * or fallback model: if the model declines (stop_reason "refusal"), the user
 * sees that it declined. Reasoning counts toward max_tokens, so the cap
 * (AI_MAX_OUTPUT_TOKENS) leaves headroom above the short structured answers.
 */
async function run<T>(client: Anthropic, prompt: string, schema: Parameters<typeof zodOutputFormat>[0]): Promise<T> {
  const maxTokens = readAiLimits().maxOutputTokens;
  const out = await guardedCall(await getSpendGuard(), "assistant", MODEL, worstCaseUSD(MODEL, SYSTEM.length + prompt.length, maxTokens), () =>
    client.messages.parse({
      model: MODEL,
      max_tokens: maxTokens,
      system: SYSTEM,
      output_config: { effort: "low", format: zodOutputFormat(schema) },
      messages: [{ role: "user", content: prompt }],
    }),
  );
  if ("denied" in out) throw new BudgetError(DENY_TEXT[out.denied]);
  const response = out.response;
  if (response.stop_reason === "refusal") throw new RefusedError();
  if (response.stop_reason === "max_tokens") throw new TruncatedError();
  if (!response.parsed_output) throw new Error("The response could not be parsed.");
  return response.parsed_output as T;
}

function errorResponse(err: unknown) {
  if (err instanceof BudgetError) return NextResponse.json({ error: "budget", message: `${err.message} The editor still works without the assistant.` }, { status: 429 });
  if (err instanceof RefusedError) return NextResponse.json({ error: "refused", message: "The assistant couldn't help with this text. Try rephrasing it." }, { status: 422 });
  if (err instanceof TruncatedError) return NextResponse.json({ error: "truncated", message: "The text was too long to process in one go. Try a shorter selection." }, { status: 502 });
  if (err instanceof Anthropic.AuthenticationError) return NextResponse.json({ error: "not_configured", message: "The server's ANTHROPIC_API_KEY was rejected. Check the key." }, { status: 503 });
  if (err instanceof Anthropic.RateLimitError) return NextResponse.json({ error: "rate_limited", message: "The AI service is busy. Try again shortly." }, { status: 429 });
  if (err instanceof Anthropic.BadRequestError) {
    // Usually an unsupported model id in ANTHROPIC_MODEL.
    console.error("AI request rejected", err.status, err.message);
    return NextResponse.json({ error: "upstream", message: "The AI service rejected the request. Check ANTHROPIC_MODEL." }, { status: 502 });
  }
  if (err instanceof Anthropic.APIError) {
    console.error("AI request failed", err.status, err.message);
    return NextResponse.json({ error: "upstream", message: "The AI service returned an error. Try again." }, { status: 502 });
  }
  console.error("AI request failed", err);
  return NextResponse.json({ error: "server", message: "Something went wrong. Try again." }, { status: 500 });
}
