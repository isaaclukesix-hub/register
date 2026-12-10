/**
 * The shared research catalog: scholarship facts verified against official
 * pages, reused across sessions so the same program is not researched twice.
 *
 * What is stored: normalized facts (name, sponsor, amounts, dates, eligibility
 * limits, requirement types), the official URL, short evidence quotes as
 * provenance, verification status and dates. What is never stored: student
 * profiles or answers, search result payloads, page copies or descriptions.
 * Usage rows hold counts and cost only. Coverage rows record which research
 * topics (a university, a state, a field, a theme) were searched and when, so
 * the same topic isn't paid for again while its results are fresh. Funnel rows
 * are daily aggregate counts per event and traffic source: no identifiers.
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
  /** Which feature spent it. Older rows have none and were research. */
  kind?: string;
  /** API requests made. */
  calls?: number;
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

/** One research topic searched before, keyed by a hash of the topic (never by student). */
export interface CoverageEntry {
  key: string;
  category: string;
  label: string;
  lastRunAt: string;
  leads: number;
  verified: number;
}

export interface FunnelCount {
  day: string;
  event: string;
  source: string;
  count: number;
}

export interface CatalogStore {
  kind: "supabase" | "file" | "memory";
  list(): Promise<Scholarship[]>;
  upsert(records: Scholarship[]): Promise<number>;
  remove(id: string): Promise<boolean>;
  recordUsage(e: UsageEntry): Promise<void>;
  /** Usage rows since an ISO time, across every instance that shares the store. */
  usageSince(iso: string): Promise<UsageEntry[]>;
  /** Estimated AI spend since 00:00 UTC. */
  spentTodayUSD(): Promise<number>;
  getCoverage(keys: string[]): Promise<Map<string, CoverageEntry>>;
  putCoverage(entries: CoverageEntry[]): Promise<void>;
  addFunnel(day: string, event: string, source: string, n?: number): Promise<void>;
  funnelSince(day: string): Promise<FunnelCount[]>;
}

const MAX_RECORDS = 5_000;
const MAX_USAGE = 20_000;
const MAX_COVERAGE = 5_000;
const FUNNEL_DAYS = 180;
const todayUTC = () => new Date().toISOString().slice(0, 10);

/** Merges an incoming record with the stored one for the same program: newer verification wins, sources are unioned, founder review is kept. */
export function mergeRecord(prev: Scholarship | undefined, next: Scholarship): Scholarship {
  if (!prev) return next;
  const newer = (next.verification?.checkedAt ?? "") >= (prev.verification?.checkedAt ?? "") ? next : prev;
  const other = newer === next ? prev : next;
  const sources = [...newer.sources, ...other.sources.filter((s) => !newer.sources.some((x) => x.url === s.url))].slice(0, 10);
  const reviewedAt = prev.verification?.reviewedAt ?? next.verification?.reviewedAt;
  const firstVerifiedAt = firstSeen(prev) ?? firstSeen(next);
  return {
    ...newer,
    sources,
    verification: newer.verification ? { ...newer.verification, ...(reviewedAt ? { reviewedAt } : {}), ...(firstVerifiedAt ? { firstVerifiedAt } : {}) } : undefined,
  };
}

function firstSeen(s: Scholarship): string | undefined {
  return s.verification?.firstVerifiedAt ?? s.verification?.checkedAt;
}

const keyOf = (s: Scholarship) => s.id;

export class MemoryCatalogStore implements CatalogStore {
  kind: CatalogStore["kind"] = "memory";
  protected records = new Map<string, Scholarship>();
  protected usage: UsageEntry[] = [];
  protected coverage = new Map<string, CoverageEntry>();
  protected funnel = new Map<string, number>();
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
  async usageSince(iso: string) {
    return this.usage.filter((u) => u.at >= iso);
  }
  async spentTodayUSD() {
    return (await this.usageSince(`${todayUTC()}T00:00:00.000Z`)).reduce((n, u) => n + u.costUSD, 0);
  }
  async getCoverage(keys: string[]) {
    const out = new Map<string, CoverageEntry>();
    for (const k of keys) {
      const c = this.coverage.get(k);
      if (c) out.set(k, c);
    }
    return out;
  }
  async putCoverage(entries: CoverageEntry[]) {
    for (const e of entries) this.coverage.set(e.key, e);
    if (this.coverage.size > MAX_COVERAGE) {
      const oldest = [...this.coverage.values()].sort((a, b) => a.lastRunAt.localeCompare(b.lastRunAt));
      for (const c of oldest.slice(0, this.coverage.size - MAX_COVERAGE)) this.coverage.delete(c.key);
    }
    await this.persist();
  }
  async addFunnel(day: string, event: string, source: string, n = 1) {
    const k = `${day}|${event}|${source}`;
    this.funnel.set(k, (this.funnel.get(k) ?? 0) + n);
    const cutoff = new Date(Date.now() - FUNNEL_DAYS * 86_400_000).toISOString().slice(0, 10);
    for (const key of this.funnel.keys()) if (key.slice(0, 10) < cutoff) this.funnel.delete(key);
    await this.persist();
  }
  async funnelSince(day: string) {
    return [...this.funnel.entries()].flatMap(([k, count]) => {
      const [d, event, source] = k.split("|");
      return d >= day ? [{ day: d, event, source, count }] : [];
    });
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
        const data = JSON.parse(raw) as { records?: unknown[]; usage?: UsageEntry[]; coverage?: CoverageEntry[]; funnel?: Record<string, number> };
        for (const r of data.records ?? []) {
          const ok = scholarshipSchema.safeParse(r);
          if (ok.success) this.records.set(ok.data.id, ok.data);
        }
        this.usage = Array.isArray(data.usage) ? data.usage.slice(-MAX_USAGE) : [];
        for (const c of Array.isArray(data.coverage) ? data.coverage : []) if (c && typeof c.key === "string") this.coverage.set(c.key, c);
        for (const [k, v] of Object.entries(data.funnel ?? {})) if (typeof v === "number") this.funnel.set(k, v);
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
  async usageSince(iso: string) {
    await this.load();
    return super.usageSince(iso);
  }
  async getCoverage(keys: string[]) {
    await this.load();
    return super.getCoverage(keys);
  }
  async putCoverage(entries: CoverageEntry[]) {
    await this.load();
    return super.putCoverage(entries);
  }
  async addFunnel(day: string, event: string, source: string, n = 1) {
    await this.load();
    return super.addFunnel(day, event, source, n);
  }
  async funnelSince(day: string) {
    await this.load();
    return super.funnelSince(day);
  }
  protected async persist() {
    const snapshot = JSON.stringify({ version: 2, records: [...this.records.values()], usage: this.usage, coverage: [...this.coverage.values()], funnel: Object.fromEntries(this.funnel) });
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
  private db: Promise<import("@supabase/supabase-js").SupabaseClient> | null = null;
  // Every search reads the catalog: keep a short-lived copy so a burst of visitors costs one query.
  private cache: { at: number; records: Scholarship[] } | null = null;
  private async client() {
    this.db ??= import("@supabase/supabase-js").then(({ createClient }) =>
      createClient(this.url, this.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }),
    );
    return this.db;
  }
  async list() {
    if (this.cache && Date.now() - this.cache.at < 60_000) return this.cache.records;
    const db = await this.client();
    const { data, error } = await db.from("scholarship_catalog").select("record").limit(MAX_RECORDS);
    if (error) throw new Error(`catalog read failed: ${error.message}`);
    const records = (data ?? []).flatMap((row) => {
      const ok = scholarshipSchema.safeParse(row.record);
      return ok.success ? [ok.data] : [];
    });
    this.cache = { at: Date.now(), records };
    return records;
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
    this.cache = null;
    if (error) throw new Error(`catalog write failed: ${error.message}`);
    return rows.length;
  }
  async remove(id: string) {
    const db = await this.client();
    const { error, count } = await db.from("scholarship_catalog").delete({ count: "exact" }).eq("id", id);
    this.cache = null;
    return !error && (count ?? 0) > 0;
  }
  async recordUsage(e: UsageEntry) {
    const db = await this.client();
    await db.from("research_usage").insert({
      kind: e.kind ?? "research",
      calls: e.calls ?? 0,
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
  async usageSince(iso: string) {
    const db = await this.client();
    const { data, error } = await db
      .from("research_usage")
      .select("created_at, kind, calls, mode, founder, searches, fetches, input_tokens, output_tokens, cost_usd, stopped, verified")
      .gte("created_at", iso)
      .order("created_at", { ascending: true })
      .limit(MAX_USAGE);
    if (error) throw new Error(`usage read failed: ${error.message}`);
    return (data ?? []).map(
      (r): UsageEntry => ({
        at: new Date(r.created_at as string).toISOString(),
        kind: (r.kind as string) ?? "research",
        calls: Number(r.calls ?? 0),
        mode: String(r.mode ?? ""),
        founder: Boolean(r.founder),
        searches: Number(r.searches ?? 0),
        fetches: Number(r.fetches ?? 0),
        inputTokens: Number(r.input_tokens ?? 0),
        outputTokens: Number(r.output_tokens ?? 0),
        costUSD: Number(r.cost_usd ?? 0),
        stopped: (r.stopped as string | null) ?? null,
        verified: Number(r.verified ?? 0),
      }),
    );
  }
  async spentTodayUSD() {
    return (await this.usageSince(`${todayUTC()}T00:00:00.000Z`)).reduce((n, u) => n + u.costUSD, 0);
  }
  async getCoverage(keys: string[]) {
    const out = new Map<string, CoverageEntry>();
    if (!keys.length) return out;
    const db = await this.client();
    const { data } = await db.from("research_coverage").select("key, category, label, last_run_at, leads, verified").in("key", keys);
    for (const r of data ?? [])
      out.set(r.key as string, {
        key: r.key as string,
        category: r.category as string,
        label: r.label as string,
        lastRunAt: new Date(r.last_run_at as string).toISOString(),
        leads: Number(r.leads ?? 0),
        verified: Number(r.verified ?? 0),
      });
    return out;
  }
  async putCoverage(entries: CoverageEntry[]) {
    if (!entries.length) return;
    const db = await this.client();
    await db.from("research_coverage").upsert(
      entries.map((e) => ({ key: e.key, category: e.category, label: e.label.slice(0, 200), last_run_at: e.lastRunAt, leads: e.leads, verified: e.verified })),
      { onConflict: "key" },
    );
  }
  async addFunnel(day: string, event: string, source: string, n = 1) {
    const db = await this.client();
    await db.rpc("increment_funnel", { p_day: day, p_event: event, p_source: source, p_n: n });
  }
  async funnelSince(day: string) {
    const db = await this.client();
    const { data } = await db.from("funnel_daily").select("day, event, source, count").gte("day", day).limit(20_000);
    return (data ?? []).map((r) => ({ day: String(r.day), event: String(r.event), source: String(r.source), count: Number(r.count ?? 0) }));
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
