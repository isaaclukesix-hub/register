"use client";
/**
 * Client state for the anonymous discovery flow. Kept in memory by default;
 * saved to this device only when the student turns that on.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { emptyProfile, discoveryStateSchema, scholarshipSchema, type Scholarship, type StudentProfile } from "@/lib/scholarships/schema";
import type { DiscoveryEvent, ResearchActivity, ResearchSummary, ResultEvent, StageId } from "@/lib/scholarships/providers";
import type { Recommendation } from "@/lib/scholarships/ranking";

export const LOCAL_KEY = "scholarforge.discovery.v1";
/** Handoff to the workspace when the student chooses to track applications. */
export const HANDOFF_KEY = "scholarforge.discovery.handoff";
const WORKSPACE_KEY = "scholarforge.workspace.v1";
/** Copy of the founder's curated records, kept so discovery can use them in cloud mode too. */
export const CURATED_KEY = "scholarforge.curated.v1";

export type ResearchMode = "standard" | "deep";
/** Live research progress, shown alongside results that are already visible. */
export interface ResearchState {
  status: "running" | "done" | "unavailable" | "cancelled" | "failed";
  mode?: ResearchMode;
  tasks: { id: string; label: string; category: string }[];
  /** Activities in the order they started; each is a real call the server is making. */
  activities: ResearchActivity[];
  summary?: ResearchSummary;
  /** Founder-only diagnostic report. */
  report?: unknown;
  message?: string;
}

export type SearchState =
  | { phase: "idle" }
  | { phase: "running"; stages: Partial<Record<StageId, { status: "start" | "done"; detail?: string }>>; sources: Extract<DiscoveryEvent, { type: "source" }>[] }
  | { phase: "done"; result: ResultEvent; sources: Extract<DiscoveryEvent, { type: "source" }>[]; research?: ResearchState }
  | { phase: "error"; message: string }
  | { phase: "cancelled" };

export const REPORT_KEY = "scholarforge.research-report.v1";

/** Which documents exist in the local workspace, used only to rank (never sent with names or content). */
function localMaterials(): { resume?: boolean; transcript?: boolean } {
  try {
    const ws = JSON.parse(window.localStorage.getItem(WORKSPACE_KEY) || "null");
    return { resume: Boolean(ws?.resumes?.length), transcript: Boolean(ws?.transcripts?.length) };
  } catch {
    return {};
  }
}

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

  const run = useCallback(async (p: StudentProfile, mode: ResearchMode = "standard") => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    const sources: Extract<DiscoveryEvent, { type: "source" }>[] = [];
    let stages: Extract<SearchState, { phase: "running" }>["stages"] = {};
    let result: ResultEvent | null = null;
    let research: ResearchState | undefined;
    const showDone = () => result && setSearch({ phase: "done", result, sources: [...sources], research: research && { ...research, activities: [...research.activities] } });
    setSearch({ phase: "running", stages, sources });
    try {
      const res = await fetch("/api/scholarships/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile: p, curated: localCurated(), research: { mode }, materials: localMaterials() }),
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
            result = e;
            showDone();
          } else if (e.type === "research_start") {
            research = { status: "running", mode: e.mode, tasks: e.tasks, activities: [] };
            showDone();
          } else if (e.type === "activity" && research) {
            const i = research.activities.findIndex((a) => a.id === e.id);
            const a: ResearchActivity = { id: e.id, label: e.label, status: e.status, detail: e.detail };
            if (i >= 0) research.activities[i] = a;
            else research.activities.push(a);
            showDone();
          } else if (e.type === "research_done") {
            research = { ...(research ?? { tasks: [], activities: [] }), status: e.summary.failed ? "failed" : "done", summary: e.summary, report: e.report };
            if (e.report) {
              try {
                window.localStorage.setItem(REPORT_KEY, JSON.stringify(e.report));
              } catch {}
            }
            showDone();
          } else if (e.type === "research_unavailable") {
            research = { status: "unavailable", tasks: [], activities: [], message: e.message };
            showDone();
          }
        }
      }
      // The stream ended. If research was still marked running, the connection dropped.
      if (research?.status === "running") {
        research = { ...research, status: "failed", message: "The connection closed before research finished. Results so far are kept." };
        showDone();
      }
      if (result && result.partial) {
        result = { ...result, partial: false };
        showDone();
      }
    } catch (e) {
      if (result) {
        // Keep everything already verified; only the research stops.
        research = research
          ? { ...research, status: c.signal.aborted ? "cancelled" : "failed", message: c.signal.aborted ? "Research stopped. Results found so far are kept." : "Research stopped early. Results found so far are kept." }
          : undefined;
        result = { ...result, partial: false };
        if (ctrl.current === c || !c.signal.aborted) showDone();
      } else if (c.signal.aborted) setSearch({ phase: "cancelled" });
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
