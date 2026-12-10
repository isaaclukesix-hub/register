/**
 * Merges records that describe the same program (from several providers or a
 * curated copy). Identity is the official URL's host+path, or provider+name.
 */
import type { Scholarship } from "./schema";

const programKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** Official page plus program name: one page can list several programs. */
export function identity(s: Scholarship): string {
  try {
    const u = new URL(s.url);
    return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}#${programKey(s.name)}`.toLowerCase();
  } catch {
    return `${s.provider}|${s.name}`.toLowerCase();
  }
}
const nameKey = (s: Scholarship) => `${s.provider}|${s.name}`.toLowerCase().replace(/[^a-z0-9|]+/g, "");

/** Keeps the most recently checked record for each program and unions their sources. */
export function dedupe(records: Scholarship[]): Scholarship[] {
  const byKey = new Map<string, Scholarship>();
  const alias = new Map<string, string>();
  const latest = (s: Scholarship) => s.sources.map((x) => x.checkedAt).sort().at(-1) ?? "";
  for (const r of records) {
    const k = alias.get(nameKey(r)) ?? identity(r);
    const cur = byKey.get(k);
    if (!cur) {
      byKey.set(k, r);
      alias.set(nameKey(r), k);
      continue;
    }
    const [keep, other] = latest(r) > latest(cur) ? [r, cur] : [cur, r];
    const sources = [...keep.sources, ...other.sources.filter((s) => !keep.sources.some((k2) => k2.url === s.url))];
    byKey.set(k, { ...keep, sources });
  }
  return [...byKey.values()];
}
