import { z } from "zod";
import { catalogProvider, curatedProvider, runDiscovery, type DiscoveryEvent } from "@/lib/scholarships/providers";
import { studentProfileSchema } from "@/lib/scholarships/schema";
import { clientIp, limit, tooMany } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  profile: studentProfileSchema,
  // Records the student curated themselves; validated again inside the pipeline.
  curated: z.array(z.unknown()).max(300).default([]),
});

/**
 * Streams discovery progress as newline-delimited JSON. Each event corresponds
 * to work the server is actually doing; nothing is padded or delayed.
 */
export async function POST(req: Request) {
  const rl = limit(`search:${clientIp(req)}`, 20, 60_000);
  if (!rl.ok) return tooMany(rl.retryAfter);
  if (Number(req.headers.get("content-length") || 0) > 1_500_000) return Response.json({ error: "Request too large." }, { status: 413 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "The profile couldn't be read.", issues: parsed.error.issues.slice(0, 5) }, { status: 400 });

  const { profile, curated } = parsed.data;
  const providers = [catalogProvider, ...(curated.length ? [curatedProvider(curated)] : [])];
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (e: DiscoveryEvent) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      try {
        await runDiscovery(profile, providers, emit, req.signal);
      } catch (e) {
        if (!(e instanceof DOMException && e.name === "AbortError")) {
          console.error("Discovery failed", e);
          controller.enqueue(encoder.encode(JSON.stringify({ type: "error", message: "The search failed. Try again." }) + "\n"));
        }
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
