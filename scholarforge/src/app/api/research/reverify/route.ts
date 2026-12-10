import { timingSafeEqual } from "node:crypto";
import { DENY_TEXT, getSpendGuard } from "@/lib/ai/spend";
import { createResearchClient } from "@/lib/research/anthropic";
import { readResearchConfig } from "@/lib/research/config";
import { reverifyCatalog } from "@/lib/research/reverify";
import { getCatalogStore } from "@/lib/research/store";
import { isFounder } from "@/lib/server/founder";
import { limit, tooMany } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function cronAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET ?? "";
  const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  return secret.length >= 16 && got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

/**
 * Re-checks catalog records that are stale, near their deadline or possibly
 * broken. Founder-only, or a scheduler holding CRON_SECRET. Uses the standard
 * mode's limits inside the AI spend guard.
 */
async function run(req: Request) {
  if (!cronAuthorized(req) && !(await isFounder())) return Response.json({ error: "Not found" }, { status: 404 });
  const rl = limit("reverify", 6, 60 * 60_000);
  if (!rl.ok) return tooMany(rl.retryAfter);
  const cfg = readResearchConfig();
  if (!cfg.enabled || !cfg.apiKeyPresent || cfg.emergencyStop) return Response.json({ error: "Live research is not enabled on this server." }, { status: 409 });
  const guard = await getSpendGuard();
  const lim = cfg.modes.standard;
  const r = await guard.reserve("reverify", lim.maxCostUSD, { minUSD: 0.02, calls: lim.maxFetches * 2 });
  if (!r.ok) return Response.json({ error: `${DENY_TEXT[r.reason]} Re-verification was not started.` }, { status: 429 });
  let costUSD = 0;
  let calls = 0;
  try {
    const result = await reverifyCatalog(createResearchClient(), { ...cfg, modes: { ...cfg.modes, standard: { ...lim, maxCostUSD: r.usd } } }, getCatalogStore(cfg.catalogFile), req.signal);
    costUSD = result.costUSD;
    calls = result.calls;
    return Response.json(result);
  } finally {
    await guard.settle(r, "reverify", { costUSD, calls, founder: true });
  }
}

export const POST = run;
// Vercel Cron sends GET requests.
export const GET = run;
