/**
 * One structured-output call to Claude, shared by server routes. No retries on
 * another model: a refusal is surfaced to the caller as RefusedError.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

export const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);

export class RefusedError extends Error {}
export class TruncatedError extends Error {}

// Reasoning counts toward max_tokens, so leave headroom above the short answers.
const MAX_TOKENS = 8000;

export async function structuredCall<T>(system: string, prompt: string, schema: Parameters<typeof zodOutputFormat>[0]): Promise<T> {
  const client = new Anthropic();
  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: MAX_TOKENS,
    system,
    output_config: { effort: "low", format: zodOutputFormat(schema) },
    messages: [{ role: "user", content: prompt }],
  });
  if (response.stop_reason === "refusal") throw new RefusedError();
  if (response.stop_reason === "max_tokens") throw new TruncatedError();
  if (!response.parsed_output) throw new Error("Unparseable response");
  return response.parsed_output as T;
}
