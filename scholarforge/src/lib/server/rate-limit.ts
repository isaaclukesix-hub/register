/**
 * Fixed-window, in-memory rate limiter. Each serverless instance keeps its own
 * counters, so this blunts abuse from a single client but is not a global quota.
 * For a hard global limit, back this with a shared store (for example Upstash
 * Redis) — the call sites only depend on `limit()`.
 */
type Bucket = { count: number; reset: number };
const buckets = new Map<string, Bucket>();

export function limit(key: string, max: number, windowMs: number): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  if (buckets.size > 10_000) {
    for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k);
    if (buckets.size > 10_000) buckets.clear();
  }
  const b = buckets.get(key);
  if (!b || b.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return { ok: true, retryAfter: 0 };
  }
  b.count += 1;
  return { ok: b.count <= max, retryAfter: Math.ceil((b.reset - now) / 1000) };
}

/** Best-effort client address. On Vercel, x-forwarded-for is set by the platform. */
export function clientIp(req: Request): string {
  return req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export function tooMany(retryAfter: number, message = "Too many requests. Try again in a minute.") {
  return Response.json({ error: "rate_limited", message }, { status: 429, headers: { "Retry-After": String(retryAfter) } });
}
