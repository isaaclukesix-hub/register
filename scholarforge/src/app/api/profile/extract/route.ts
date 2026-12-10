import { NextResponse } from "next/server";
import { z } from "zod";
import { ACTIVITY_CATEGORIES } from "@/lib/scholarships/schema";
import { extractActivities, extractionSchema } from "@/lib/onboarding/extract";
import { aiConfigured, BudgetError, RefusedError, structuredCall } from "@/lib/ai/structured";
import { clientIp, limit, tooMany } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

const SYSTEM = `You turn a high school student's own description of their activities into structured records.
Rules:
- Extract only what the text states. Never invent activities, roles, years, awards, numbers or results.
- Never infer sensitive attributes (race, ethnicity, religion, health, disability, income, immigration status, sexuality). If the student mentions a faith community activity, record the activity only.
- Categories must be one of: ${ACTIVITY_CATEGORIES.join(", ")}.
- "founded" only if they say they started or founded it; "leadership" only for a stated leadership role.
- followUps: up to 3 short, friendly questions about missing details that could matter for scholarships (for example years involved or awards), never assuming the answer.
- majors: only fields of study the student explicitly says they want to study.`;

export async function POST(req: Request) {
  const rl = limit(`extract:${clientIp(req)}`, 10, 60 * 60_000);
  const body = z.object({ text: z.string().trim().min(3).max(2000) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Write a sentence or two about your activities." }, { status: 400 });

  const rules = extractActivities(body.data.text);
  if (!aiConfigured() || !rl.ok) return rl.ok ? NextResponse.json({ source: "rules", extraction: rules }) : tooMany(rl.retryAfter);
  try {
    const ai = await structuredCall<unknown>(SYSTEM, `<student_text>\n${body.data.text}\n</student_text>`, extractionSchema, { kind: "profile_extract" });
    const parsed = extractionSchema.safeParse(ai);
    // If the model's output fails validation, use the rule-based draft instead.
    return NextResponse.json(parsed.success ? { source: "ai", extraction: parsed.data } : { source: "rules", extraction: rules });
  } catch (e) {
    // Over the AI budget: the rule-based reading still works, so the student isn't blocked.
    if (e instanceof BudgetError) return NextResponse.json({ source: "rules", extraction: rules });
    if (e instanceof RefusedError) return NextResponse.json({ source: "rules", extraction: rules, note: "The assistant declined; showing the basic reading instead." });
    console.error("Extraction failed", e);
    return NextResponse.json({ source: "rules", extraction: rules });
  }
}
