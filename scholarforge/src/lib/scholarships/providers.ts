/**
 * Scholarship providers and the discovery pipeline.
 *
 * A provider turns a (minimized) profile query into scholarship records from one
 * source. Providers are untrusted at the boundary: their output is validated and
 * anything invalid is dropped and counted. The pipeline reports each real stage
 * it runs so the UI can show genuine progress.
 */
import catalogJson from "@/data/scholarships/verified.json";
import { dedupe } from "./dedupe";
import { profileConcepts } from "./concepts";
import { rankScholarships, type Excluded, type RankOptions, type Recommendation } from "./ranking";
import { scholarshipSchema, type Scholarship, type StudentProfile } from "./schema";

export interface ProviderQuery {
  /** Only the fields providers need; no names or contact details. */
  gradeLevel?: string;
  state?: string;
  colleges: string[];
  concepts: string[];
}
export interface ScholarshipProvider {
  id: string;
  label: string;
  search(q: ProviderQuery, signal: AbortSignal): Promise<unknown[]>;
}

export function validateRecords(raw: unknown[], providerId: string): { records: Scholarship[]; invalid: number } {
  const records: Scholarship[] = [];
  let invalid = 0;
  for (const r of raw) {
    const parsed = scholarshipSchema.safeParse(r);
    if (parsed.success) records.push({ ...parsed.data, providerId: parsed.data.providerId || providerId });
    else invalid++;
  }
  return { records, invalid };
}

/** The reviewed catalog that ships with the app (src/data/scholarships/verified.json). */
export const catalogProvider: ScholarshipProvider = {
  id: "catalog",
  label: "ScholarForge verified catalog",
  async search() {
    return catalogJson as unknown[];
  },
};

/** Records verified by earlier live research sessions (the shared research catalog). */
export function researchCatalogProvider(load: () => Promise<Scholarship[]>): ScholarshipProvider {
  return { id: "research-catalog", label: "Previously verified research", search: () => load() };
}

/** Records the signed-in student or founder curated from official pages themselves. */
export function curatedProvider(records: unknown[]): ScholarshipProvider {
  return { id: "curated", label: "Your verified records", search: async () => records };
}

export type StageId = "profile" | "sources" | "verify" | "eligibility" | "rank";
export const STAGE_LABELS: Record<StageId, string> = {
  profile: "Reviewing your profile",
  sources: "Searching scholarship sources",
  verify: "Checking deadlines and source dates",
  eligibility: "Checking eligibility requirements",
  rank: "Organizing your recommendations",
};

export type ResultEvent = {
  type: "result";
  recommendations: Recommendation[];
  /** Legitimate programs whose current deadline could not be confirmed. Browse only. */
  browse: Recommendation[];
  excluded: { id: string; name: string; reason: string }[];
  sourcesSearched: number;
  sourcesFailed: number;
  totalRecords: number;
  /** True while live research is still adding verified records. */
  partial?: boolean;
};

export type ResearchActivity = { id: string; label: string; status: "start" | "done" | "failed" | "skipped"; detail?: string };

export type DiscoveryEvent =
  | { type: "stage"; stage: StageId; status: "start" | "done"; detail?: string }
  | { type: "source"; provider: string; label: string; status: "ok" | "failed" | "timeout"; count: number; invalid: number }
  | ResultEvent
  | { type: "research_start"; mode: "standard" | "deep"; tasks: { id: string; label: string; category: string }[] }
  | ({ type: "activity" } & ResearchActivity)
  | { type: "research_done"; summary: ResearchSummary; report?: unknown }
  | { type: "research_unavailable"; reason: string; message: string };

export interface ResearchSummary {
  verified: number;
  candidates: number;
  stopped: string | null;
  failed: boolean;
  /** Topics skipped because they were researched recently (their verified results are already included). */
  topicsReused?: number;
  /** Topics actually searched this session. */
  topicsSearched?: number;
}

export function toResultEvent(
  ranked: { recommendations: Recommendation[]; browse: Recommendation[]; excluded: Excluded[] },
  meta: { sourcesSearched: number; sourcesFailed: number; totalRecords: number; partial?: boolean },
): ResultEvent {
  return {
    type: "result",
    recommendations: ranked.recommendations,
    browse: ranked.browse,
    excluded: ranked.excluded.map((x) => ({ id: x.scholarship.id, name: x.scholarship.name, reason: x.reason })),
    ...meta,
  };
}

export function toQuery(p: StudentProfile, concepts = profileConcepts(p)): ProviderQuery {
  return { gradeLevel: p.gradeLevel, state: p.state, colleges: p.colleges.map((c) => c.name), concepts: [...concepts.keys()] };
}

const PROVIDER_TIMEOUT_MS = 8000;

export async function runDiscovery(
  profile: StudentProfile,
  providers: ScholarshipProvider[],
  emit: (e: DiscoveryEvent) => void,
  signal: AbortSignal = new AbortController().signal,
  today = new Date(),
  opts: RankOptions & { partial?: boolean } = {},
): Promise<{ recommendations: Recommendation[]; browse: Recommendation[]; excluded: Excluded[]; records: Scholarship[]; sourcesFailed: number }> {
  emit({ type: "stage", stage: "profile", status: "start" });
  const concepts = profileConcepts(profile);
  emit({ type: "stage", stage: "profile", status: "done", detail: `${concepts.size} interest areas from your answers` });

  emit({ type: "stage", stage: "sources", status: "start", detail: `${providers.length} source${providers.length === 1 ? "" : "s"}` });
  const query = toQuery(profile, concepts);
  const all: Scholarship[] = [];
  let failed = 0;
  await Promise.all(
    providers.map(async (p) => {
      const ctrl = new AbortController();
      const onAbort = () => ctrl.abort();
      signal.addEventListener("abort", onAbort);
      const timer = setTimeout(() => ctrl.abort(), PROVIDER_TIMEOUT_MS);
      try {
        const raw = await Promise.race([
          p.search(query, ctrl.signal),
          new Promise<never>((_, rej) => ctrl.signal.addEventListener("abort", () => rej(new Error("aborted")))),
        ]);
        const { records, invalid } = validateRecords(Array.isArray(raw) ? raw : [], p.id);
        all.push(...records);
        emit({ type: "source", provider: p.id, label: p.label, status: "ok", count: records.length, invalid });
      } catch {
        failed++;
        emit({ type: "source", provider: p.id, label: p.label, status: ctrl.signal.aborted && !signal.aborted ? "timeout" : "failed", count: 0, invalid: 0 });
      } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", onAbort);
      }
    }),
  );
  if (signal.aborted) throw new DOMException("Search cancelled", "AbortError");
  emit({ type: "stage", stage: "sources", status: "done", detail: `${all.length} records` });

  emit({ type: "stage", stage: "verify", status: "start" });
  const unique = dedupe(all);
  emit({ type: "stage", stage: "verify", status: "done", detail: unique.length < all.length ? `${all.length - unique.length} duplicates merged` : undefined });

  emit({ type: "stage", stage: "eligibility", status: "start" });
  const ranked = rankScholarships(unique, profile, today, opts);
  emit({ type: "stage", stage: "eligibility", status: "done", detail: `${ranked.excluded.length} set aside` });

  emit({ type: "stage", stage: "rank", status: "start" });
  emit({ type: "stage", stage: "rank", status: "done" });
  emit(toResultEvent(ranked, { sourcesSearched: providers.length, sourcesFailed: failed, totalRecords: unique.length, partial: opts.partial }));
  return { ...ranked, records: unique, sourcesFailed: failed };
}
