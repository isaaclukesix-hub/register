import type { AiRequest, DiscoverResult, ReviewResult, TextResult } from "./schema";

export class AiError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message);
  }
}

export async function callAi(req: Extract<AiRequest, { action: "review" }>): Promise<ReviewResult>;
export async function callAi(req: Extract<AiRequest, { action: "discover" }>): Promise<DiscoverResult>;
export async function callAi(req: AiRequest): Promise<TextResult>;
export async function callAi(req: AiRequest): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch("/api/ai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req) });
  } catch {
    throw new AiError("You appear to be offline.", "network");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new AiError(data.message || "The assistant is unavailable.", data.error || "server");
  return data;
}

export async function aiStatus(): Promise<{ configured: boolean }> {
  try {
    const res = await fetch("/api/ai", { cache: "no-store" });
    return await res.json();
  } catch {
    return { configured: false };
  }
}
