"use client";
/**
 * Client state for the anonymous discovery flow. Kept in memory by default;
 * saved to this device only when the student turns that on.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { emptyProfile, discoveryStateSchema, scholarshipSchema, type Scholarship, type StudentProfile } from "@/lib/scholarships/schema";
import type { DiscoveryEvent, StageId } from "@/lib/scholarships/providers";
import type { Recommendation } from "@/lib/scholarships/ranking";

export const LOCAL_KEY = "scholarforge.discovery.v1";
/** Handoff to the workspace when the student chooses to track applications. */
export const HANDOFF_KEY = "scholarforge.discovery.handoff";
const WORKSPACE_KEY = "scholarforge.workspace.v1";
/** Copy of the founder's curated records, kept so discovery can use them in cloud mode too. */
export const CURATED_KEY = "scholarforge.curated.v1";

export type SearchState =
  | { phase: "idle" }
  | { phase: "running"; stages: Partial<Record<StageId, { status: "start" | "done"; detail?: string }>>; sources: Extract<DiscoveryEvent, { type: "source" }>[] }
  | { phase: "done"; result: Extract<DiscoveryEvent, { type: "result" }>; sources: Extract<DiscoveryEvent, { type: "source" }>[] }
  | { phase: "error"; message: string }
  | { phase: "cancelled" };

/** Curated records saved in this browser's local workspace (founder curation). */
function localCurated(): Scholarship[] {
  const out = new Map<string, Scholarship>();
  try {
    const ws = JSON.parse(window.localStorage.getItem(WORKSPACE_KEY) || "null");
    const d = discoveryStateSchema.safeParse(ws?.discovery);
    if (d.success) d.data.curated.forEach((r) => out.set(r.id, r));
    const copy = z.array(scholarshipSchema).safeParse(JSON.parse(window.localStorage.getItem(CURATED_KEY) || "[]"));
    if (copy.success) copy.data.forEach((r) => out.set(r.id, r));
  } catch {}
  return [...out.values()].slice(0, 300);
}

export function useDiscovery() {
  const [profile, setProfile] = useState<StudentProfile>(emptyProfile);
  const [history, setHistory] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [saveLocally, setSaveLocally] = useState(false);
  const [search, setSearch] = useState<SearchState>({ phase: "idle" });
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(LOCAL_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      const p = discoveryStateSchema.shape.profile.safeParse(d.profile);
      if (p.success) setProfile(p.data);
      if (Array.isArray(d.history)) setHistory(d.history.filter((x: unknown) => typeof x === "string"));
      if (Array.isArray(d.saved)) setSaved(d.saved.filter((x: unknown) => typeof x === "string"));
      setSaveLocally(true);
    } catch {}
  }, []);

  useEffect(() => {
    if (!saveLocally) return;
    try {
      window.localStorage.setItem(LOCAL_KEY, JSON.stringify({ profile, history, saved }));
    } catch {}
  }, [saveLocally, profile, history, saved]);

  const toggleLocal = useCallback((on: boolean) => {
    setSaveLocally(on);
    if (!on) window.localStorage.removeItem(LOCAL_KEY);
  }, []);

  const run = useCallback(async (p: StudentProfile) => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    const sources: Extract<DiscoveryEvent, { type: "source" }>[] = [];
    let stages: Extract<SearchState, { phase: "running" }>["stages"] = {};
    setSearch({ phase: "running", stages, sources });
    try {
      const res = await fetch("/api/scholarships/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile: p, curated: localCurated() }),
        signal: c.signal,
      });
      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || err.error || "The search couldn't start.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const e = JSON.parse(line) as DiscoveryEvent | { type: "error"; message: string };
          if (e.type === "error") throw new Error(e.message);
          if (e.type === "stage") {
            stages = { ...stages, [e.stage]: { status: e.status, detail: e.detail } };
            setSearch({ phase: "running", stages, sources: [...sources] });
          } else if (e.type === "source") {
            sources.push(e);
            setSearch({ phase: "running", stages, sources: [...sources] });
          } else if (e.type === "result") {
            setSearch({ phase: "done", result: e, sources: [...sources] });
          }
        }
      }
    } catch (e) {
      if (c.signal.aborted) setSearch({ phase: "cancelled" });
      else setSearch({ phase: "error", message: e instanceof Error ? e.message : "The search failed." });
    }
  }, []);

  const cancel = useCallback(() => ctrl.current?.abort(), []);

  /** Saves the profile and chosen scholarships for the workspace to pick up. */
  const handoff = useCallback(
    (recs: Recommendation[], focusId?: string) => {
      const records = recs.filter((r) => saved.includes(r.scholarship.id) || r.scholarship.id === focusId).map((r) => r.scholarship);
      window.sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ profile, saved: [...new Set([...saved, ...(focusId ? [focusId] : [])])], records, focusId }));
    },
    [profile, saved],
  );

  return { profile, setProfile, history, setHistory, saved, setSaved, saveLocally, toggleLocal, search, setSearch, run, cancel, handoff };
}
