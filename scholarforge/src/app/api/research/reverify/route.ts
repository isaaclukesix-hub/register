import { timingSafeEqual } from "node:crypto";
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
 * mode's limits and the daily spending cutoff.
 */
async function run(req: Request) {
  if (!cronAuthorized(req) && !(await isFounder())) return Response.json({ error: "Not found" }, { status: 404 });
  const rl = limit("reverify", 6, 60 * 60_000);
  if (!rl.ok) return tooMany(rl.retryAfter);
  const cfg = readResearchConfig();
  if (!cfg.enabled || !cfg.apiKeyPresent || cfg.emergencyStop) return Response.json({ error: "Live research is not enabled on this server." }, { status: 409 });
  const result = await reverifyCatalog(createResearchClient(), cfg, getCatalogStore(cfg.catalogFile), req.signal);
  return Response.json(result);
}

export const POST = run;
// Vercel Cron sends GET requests.
export const GET = run;
