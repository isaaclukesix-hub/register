import { z } from "zod";
import { isClientEvent, isSource } from "@/lib/analytics/events";
import { readResearchConfig } from "@/lib/research/config";
import { getCatalogStore } from "@/lib/research/store";
import { isFounder } from "@/lib/server/founder";
import { clientIp, limit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({ event: z.string().max(40), source: z.string().max(20) });

/**
 * Counts one funnel event. Stores a daily aggregate (day, event, source,
 * count) and nothing else: the IP address is used only for in-memory abuse
 * limiting and is never written anywhere. The founder's own testing is not counted.
 */
export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") || 0) > 512) return new Response(null, { status: 413 });
  if (req.headers.get("dnt") === "1" || req.headers.get("sec-gpc") === "1") return new Response(null, { status: 204 });
  if (!limit(`events:${clientIp(req)}`, 60, 60_000).ok) return new Response(null, { status: 204 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !isClientEvent(parsed.data.event) || !isSource(parsed.data.source)) return new Response(null, { status: 400 });
  if (await isFounder()) return new Response(null, { status: 204 });
  const store = getCatalogStore(readResearchConfig().catalogFile);
  await store.addFunnel(new Date().toISOString().slice(0, 10), parsed.data.event, parsed.data.source).catch(() => {});
  return new Response(null, { status: 204 });
}
