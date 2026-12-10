import { z } from "zod";
import { readResearchConfig } from "@/lib/research/config";
import { getCatalogStore } from "@/lib/research/store";
import { scholarshipSchema } from "@/lib/scholarships/schema";
import { isFounder } from "@/lib/server/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const store = () => getCatalogStore(readResearchConfig().catalogFile);
const notFound = () => Response.json({ error: "Not found" }, { status: 404 });

/** Founder curation of the shared research catalog: list, approve, correct, remove. */
export async function GET() {
  if (!(await isFounder())) return notFound();
  const records = await store().list();
  records.sort((a, b) => (b.verification?.checkedAt ?? "").localeCompare(a.verification?.checkedAt ?? ""));
  return Response.json({ records });
}

const patchSchema = z.union([
  z.object({ action: z.literal("approve"), id: z.string().max(80) }),
  z.object({ action: z.literal("replace"), record: scholarshipSchema }),
]);

export async function PATCH(req: Request) {
  if (!(await isFounder())) return notFound();
  const body = patchSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const s = store();
  const all = await s.list();
  if (body.data.action === "approve") {
    const id = body.data.id;
    const r = all.find((x) => x.id === id);
    if (!r?.verification) return notFound();
    await s.upsert([{ ...r, verification: { ...r.verification, reviewedAt: new Date().toISOString() } }]);
  } else {
    // A founder correction: kept as a person-reviewed record with the original provenance.
    const r = body.data.record;
    const prev = all.find((x) => x.id === r.id);
    if (!prev) return notFound();
    await s.upsert([{ ...r, verification: r.verification ? { ...r.verification, reviewedAt: new Date().toISOString(), checkedAt: new Date().toISOString() } : undefined }]);
  }
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!(await isFounder())) return notFound();
  const id = new URL(req.url).searchParams.get("id");
  if (!id || id.length > 80) return Response.json({ error: "Missing id" }, { status: 400 });
  return Response.json({ ok: await store().remove(id) });
}
