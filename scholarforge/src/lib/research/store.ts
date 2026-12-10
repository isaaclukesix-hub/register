/**
 * The shared research catalog: scholarship facts verified against official
 * pages, reused across sessions so the same program is not researched twice.
 *
 * What is stored: normalized facts (name, sponsor, amounts, dates, eligibility
 * limits, requirement types), the official URL, short evidence quotes as
 * provenance, verification status and dates. What is never stored: student
 * profiles or answers, search result payloads, page copies or descriptions.
 * Usage rows hold counts and cost only.
 *
 * Backends: Supabase (when SUPABASE_SERVICE_ROLE_KEY is set; see migration
 * 0004), otherwise a JSON file on the server's disk (fine for local founder
 * testing; serverless disks are ephemeral), or memory in tests.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { scholarshipSchema, type Scholarship } from "@/lib/scholarships/schema";
import { urlKey } from "./sources";

export interface UsageEntry {
  at: string;
  mode: string;
  founder: boolean;
  searches: number;
  fetches: number;
  inputTokens: number;
  outputTokens: number;
  costUSD: number;
  stopped: string | null;
  verified: number;
}

export interface CatalogStore {
  kind: "supabase" | "file" | "memory";
  list(): Promise<Scholarship[]>;
  upsert(records: Scholarship[]): Promise<number>;
  remove(id: string): Promise<boolean>;
  recordUsage(e: UsageEntry): Promise<void>;
  /** Estimated research spend since 00:00 UTC, across every instance that shares the store. */
  spentTodayUSD(): Promise<number>;
}

const MAX_RECORDS = 5_000;
const MAX_USAGE = 2_000;

/** Merges an incoming record with the stored one for the same program: newer verification wins, sources are unioned, founder review is kept. */
export function mergeRecord(prev: Scholarship | undefined, next: Scholarship): Scholarship {
  if (!prev) return next;
  const newer = (next.verification?.checkedAt ?? "") >= (prev.verification?.checkedAt ?? "") ? next : prev;
  const other = newer === next ? prev : next;
  const sources = [...newer.sources, ...other.sources.filter((s) => !newer.sources.some((x) => x.url === s.url))].slice(0, 10);
  const reviewedAt = prev.verification?.reviewedAt ?? next.verification?.reviewedAt;
  return { ...newer, sources, verification: newer.verification ? { ...newer.verification, ...(reviewedAt ? { reviewedAt } : {}) } : undefined };
}

const keyOf = (s: Scholarship) => s.id;

export class MemoryCatalogStore implements CatalogStore {
  kind: CatalogStore["kind"] = "memory";
  protected records = new Map<string, Scholarship>();
  protected usage: UsageEntry[] = [];
  async list() {
    return [...this.records.values()];
  }
  async upsert(rs: Scholarship[]) {
    let n = 0;
    for (const r of rs) {
      const ok = scholarshipSchema.safeParse(r);
      if (!ok.success) continue;
      this.records.set(keyOf(ok.data), mergeRecord(this.records.get(keyOf(ok.data)), ok.data));
      n++;
    }
    if (this.records.size > MAX_RECORDS) {
      const oldest = [...this.records.values()].sort((a, b) => (a.verification?.checkedAt ?? "").localeCompare(b.verification?.checkedAt ?? ""));
      for (const r of oldest.slice(0, this.records.size - MAX_RECORDS)) this.records.delete(r.id);
    }
    await this.persist();
    return n;
  }
  async remove(id: string) {
    const had = this.records.delete(id);
    if (had) await this.persist();
    return had;
  }
  async recordUsage(e: UsageEntry) {
    this.usage.push(e);
    if (this.usage.length > MAX_USAGE) this.usage.splice(0, this.usage.length - MAX_USAGE);
    await this.persist();
  }
  async spentTodayUSD() {
    const day = new Date().toISOString().slice(0, 10);
    return this.usage.filter((u) => u.at.startsWith(day)).reduce((n, u) => n + u.costUSD, 0);
  }
  protected async persist() {}
}

export class FileCatalogStore extends MemoryCatalogStore {
  kind: CatalogStore["kind"] = "file";
  private loaded: Promise<void> | null = null;
  private writing: Promise<void> = Promise.resolve();
  constructor(private file: string) {
    super();
  }
  private load() {
    this.loaded ??= fs
      .readFile(this.file, "utf8")
      .then((raw) => {
        const data = JSON.parse(raw) as { records?: unknown[]; usage?: UsageEntry[] };
        for (const r of data.records ?? []) {
          const ok = scholarshipSchema.safeParse(r);
          if (ok.success) this.records.set(ok.data.id, ok.data);
        }
        this.usage = Array.isArray(data.usage) ? data.usage.slice(-MAX_USAGE) : [];
      })
      .catch(() => {});
    return this.loaded;
  }
  async list() {
    await this.load();
    return super.list();
  }
  async upsert(rs: Scholarship[]) {
    await this.load();
    return super.upsert(rs);
  }
  async remove(id: string) {
    await this.load();
    return super.remove(id);
  }
  async recordUsage(e: UsageEntry) {
    await this.load();
    return super.recordUsage(e);
  }
  async spentTodayUSD() {
    await this.load();
    return super.spentTodayUSD();
  }
  protected async persist() {
    const snapshot = JSON.stringify({ version: 1, records: [...this.records.values()], usage: this.usage });
    this.writing = this.writing.then(async () => {
      try {
        await fs.mkdir(path.dirname(this.file), { recursive: true });
        const tmp = `${this.file}.${process.pid}.tmp`;
        await fs.writeFile(tmp, snapshot, "utf8");
        await fs.rename(tmp, this.file);
      } catch (e) {
        console.warn("Research catalog could not be saved to disk", (e as Error).message);
      }
    });
    return this.writing;
  }
}

export class SupabaseCatalogStore implements CatalogStore {
  kind: CatalogStore["kind"] = "supabase";
  constructor(
    private url: string,
    private serviceKey: string,
  ) {}
  private async client() {
    const { createClient } = await import("@supabase/supabase-js");
    return createClient(this.url, this.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  async list() {
    const db = await this.client();
    const { data, error } = await db.from("scholarship_catalog").select("record").limit(MAX_RECORDS);
    if (error) throw new Error(`catalog read failed: ${error.message}`);
    return (data ?? []).flatMap((row) => {
      const ok = scholarshipSchema.safeParse(row.record);
      return ok.success ? [ok.data] : [];
    });
  }
  async upsert(rs: Scholarship[]) {
    if (!rs.length) return 0;
    const db = await this.client();
    const ids = rs.map((r) => r.id);
    const { data: existing } = await db.from("scholarship_catalog").select("record").in("id", ids);
    const prev = new Map((existing ?? []).map((row) => [(row.record as Scholarship).id, row.record as Scholarship]));
    const rows = rs.flatMap((r) => {
      const ok = scholarshipSchema.safeParse(r);
      if (!ok.success) return [];
      const m = mergeRecord(prev.get(r.id), ok.data);
      return [
        {
          id: m.id,
          record: m,
          status: m.verification?.status ?? "curated",
          official_url_key: urlKey(m.url),
          deadline: m.deadline.date,
          checked_at: m.verification?.checkedAt ?? m.sources[0]?.checkedAt,
          reviewed: Boolean(m.verification?.reviewedAt),
          updated_at: new Date().toISOString(),
        },
      ];
    });
    const { error } = await db.from("scholarship_catalog").upsert(rows, { onConflict: "id" });
    if (error) throw new Error(`catalog write failed: ${error.message}`);
    return rows.length;
  }
  async remove(id: string) {
    const db = await this.client();
    const { error, count } = await db.from("scholarship_catalog").delete({ count: "exact" }).eq("id", id);
    return !error && (count ?? 0) > 0;
  }
  async recordUsage(e: UsageEntry) {
    const db = await this.client();
    await db.from("research_usage").insert({
      mode: e.mode,
      founder: e.founder,
      searches: e.searches,
      fetches: e.fetches,
      input_tokens: e.inputTokens,
      output_tokens: e.outputTokens,
      cost_usd: e.costUSD,
      stopped: e.stopped,
      verified: e.verified,
    });
  }
  async spentTodayUSD() {
    const db = await this.client();
    const since = `${new Date().toISOString().slice(0, 10)}T00:00:00Z`;
    const { data, error } = await db.from("research_usage").select("cost_usd").gte("created_at", since);
    if (error) return 0;
    return (data ?? []).reduce((n, r) => n + Number(r.cost_usd ?? 0), 0);
  }
}

let shared: CatalogStore | null = null;
export function getCatalogStore(file: string): CatalogStore {
  if (shared) return shared;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  shared = url && key ? new SupabaseCatalogStore(url, key) : new FileCatalogStore(path.resolve(process.cwd(), file));
  return shared;
}
/** Test hook. */
export function setCatalogStore(s: CatalogStore | null) {
  shared = s;
}
