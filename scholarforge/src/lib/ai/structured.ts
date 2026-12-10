/**
 * One structured-output call to Claude, shared by server routes. Every call
 * goes through the spend guard: when the AI budget doesn't allow it, it throws
 * BudgetError and the caller falls back to its non-AI path. No retries on
 * another model: a refusal is surfaced to the caller as RefusedError.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { DENY_TEXT, getSpendGuard, guardedCall, readAiLimits, worstCaseUSD, type DenyReason, type SpendKind } from "./spend";

export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);

export class RefusedError extends Error {}
export class TruncatedError extends Error {}
export class BudgetError extends Error {
  constructor(readonly reason: DenyReason) {
    super(DENY_TEXT[reason]);
  }
}

export async function structuredCall<T>(
  system: string,
  prompt: string,
  schema: Parameters<typeof zodOutputFormat>[0],
  opts: { kind: SpendKind; founder?: boolean },
): Promise<T> {
  const lim = readAiLimits();
  // Short extraction tasks use the low-cost model; reasoning counts toward max_tokens, so keep headroom.
  const model = lim.extractionModel;
  const maxTokens = Math.min(lim.maxOutputTokens, 6_000);
  const guard = await getSpendGuard();
  const client = new Anthropic();
  const out = await guardedCall(guard, opts.kind, model, worstCaseUSD(model, system.length + prompt.length + 2_000, maxTokens), () =>
    client.messages.parse({
      model,
      max_tokens: maxTokens,
      system,
      output_config: { effort: "low", format: zodOutputFormat(schema) },
      messages: [{ role: "user", content: prompt }],
    }),
    { founder: opts.founder },
  );
  if ("denied" in out) throw new BudgetError(out.denied);
  const response = out.response;
  if (response.stop_reason === "refusal") throw new RefusedError();
  if (response.stop_reason === "max_tokens") throw new TruncatedError();
  if (!response.parsed_output) throw new Error("Unparseable response");
  return response.parsed_output as T;
}
