"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Achievement, DocumentVersion, Goal, Profile, Resume, Transcript, Workspace } from "@/types";
import { DemoStore, LocalStore, SupabaseStore, isDemoSession, type Change, type WorkspaceStore } from "./store";
import { sampleWorkspace } from "./sample";
import { emptyDiscovery } from "@/lib/scholarships/schema";
import { emptyWorkspace, newResume, newTranscript } from "./factories";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { deepClone, nowIso, uid } from "@/lib/utils";

export type SaveState = "idle" | "pending" | "saving" | "saved" | "error";

interface WorkspaceApi {
  ready: boolean;
  loadError: string | null;
  mode: "local" | "cloud" | "demo";
  email?: string;
  ws: Workspace;
  saveState: SaveState;
  saveError: string | null;
  lastSavedAt: string | null;
  flush: () => Promise<void>;
  retry: () => void;

  updateProfile: (patch: Partial<Profile>) => void;

  createTranscript: (input?: Parameters<typeof newTranscript>[0], seed?: Partial<Transcript>) => Transcript;
  updateTranscript: (id: string, fn: (t: Transcript) => Transcript) => void;
  deleteTranscript: (id: string) => void;
  duplicateTranscript: (id: string) => Transcript | null;

  createResume: (input?: Parameters<typeof newResume>[0], seed?: Partial<Resume>) => Resume;
  updateResume: (id: string, fn: (r: Resume) => Resume) => void;
  deleteResume: (id: string) => void;
  duplicateResume: (id: string) => Resume | null;

  upsertAchievement: (a: Achievement) => void;
  deleteAchievement: (id: string) => void;

  upsertGoal: (g: Goal) => void;
  deleteGoal: (id: string) => void;

  saveVersion: (type: "transcript" | "resume", id: string, label: string) => void;
  deleteVersion: (id: string) => void;

  log: (message: string, href?: string) => void;
  updateDiscovery: (fn: (d: import("@/lib/scholarships/schema").DiscoveryState) => import("@/lib/scholarships/schema").DiscoveryState) => void;
  importWorkspace: (ws: Workspace) => void;
  wipe: () => Promise<void>;
}

const Ctx = createContext<WorkspaceApi | null>(null);

export function useWorkspace(): WorkspaceApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWorkspace must be used inside <WorkspaceProvider>");
  return v;
}

const DEBOUNCE_MS = 700;

function changeKey(c: Change) {
  return "id" in c ? `${c.kind}:${c.id}` : c.kind;
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [ws, setWs] = useState<Workspace>(emptyWorkspace);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [store, setStore] = useState<WorkspaceStore | null>(null);
  const [email, setEmail] = useState<string | undefined>();
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const wsRef = useRef(ws);
  wsRef.current = ws;
  const pending = useRef(new Map<string, Change>());
  const timer = useRef<number | null>(null);
  const flushing = useRef<Promise<void> | null>(null);

  // Load ------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const sb = getBrowserSupabase();
        let s: WorkspaceStore;
        if (isDemoSession()) {
          s = new DemoStore(sampleWorkspace);
        } else if (sb) {
          const { data } = await sb.auth.getUser();
          if (!data.user) {
            router.replace("/sign-in?next=/app");
            return;
          }
          setEmail(data.user.email ?? undefined);
          s = new SupabaseStore(sb, data.user.id, data.user.email ?? undefined);
        } else {
          s = new LocalStore();
        }
        const loaded = await s.load();
        if (cancelled) return;
        setStore(s);
        setWs(loaded);
        setReady(true);
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : "Could not load your workspace.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  // Persistence ----------------------------------------------------
  const flush = useCallback(async () => {
    if (!store) return;
    if (flushing.current) await flushing.current;
    if (timer.current) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    const batch = Array.from(pending.current.values());
    if (!batch.length) return;
    pending.current.clear();
    setSaveState("saving");
    const run = (async () => {
      try {
        if (store.mode !== "cloud") {
          await store.persist(batch[0], wsRef.current);
        } else {
          for (const c of batch) await store.persist(c, wsRef.current);
        }
        setSaveState(pending.current.size ? "pending" : "saved");
        setSaveError(null);
        setLastSavedAt(nowIso());
      } catch (e) {
        // Re-queue so a retry saves the same changes.
        for (const c of batch) pending.current.set(changeKey(c), c);
        setSaveState("error");
        setSaveError(e instanceof Error ? e.message : "Save failed");
      }
    })();
    flushing.current = run;
    await run;
    flushing.current = null;
  }, [store]);

  const queue = useCallback(
    (c: Change) => {
      pending.current.set(changeKey(c), c);
      setSaveState("pending");
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), DEBOUNCE_MS);
    },
    [flush],
  );

  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      if (pending.current.size === 0 || !store) return;
      if (store.persistSync) {
        // Local mode: write synchronously so nothing is lost on reload or navigation.
        store.persistSync(wsRef.current);
        pending.current.clear();
        return;
      }
      // Cloud mode: start saving and ask the browser to confirm leaving.
      void flush();
      e.preventDefault();
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [flush, store]);

  const mutate = useCallback(
    (fn: (w: Workspace) => Workspace, changes: Change[]) => {
      const next = fn(wsRef.current);
      wsRef.current = next;
      setWs(next);
      changes.forEach(queue);
    },
    [queue],
  );

  const log = useCallback(
    (message: string, href?: string) => {
      const e = { id: uid(), message, href, createdAt: nowIso() };
      mutate((w) => ({ ...w, activity: [e, ...w.activity].slice(0, 30) }), [{ kind: "activity", id: e.id }]);
    },
    [mutate],
  );

  // API -------------------------------------------------------------
  const api = useMemo<WorkspaceApi>(() => {
    const touch = <T extends { updatedAt: string }>(x: T): T => ({ ...x, updatedAt: nowIso() });
    return {
      ready,
      loadError,
      mode: store?.mode ?? (getBrowserSupabase() ? "cloud" : "local"),
      email,
      ws,
      saveState,
      saveError,
      lastSavedAt,
      flush,
      retry: () => void flush(),

      updateProfile: (patch) => mutate((w) => ({ ...w, profile: { ...w.profile, ...patch } }), [{ kind: "profile" }]),

      createTranscript: (input, seed) => {
        const p = wsRef.current.profile;
        const t = {
          ...newTranscript({ studentName: p.fullName, graduationYear: p.graduationYear, schoolName: p.schoolName, ...input }),
          ...seed,
        };
        if (p.schoolType) t.school.type = p.schoolType;
        const isFirst = wsRef.current.transcripts.length === 0;
        mutate(
          (w) => ({
            ...w,
            transcripts: [t, ...w.transcripts],
            profile: isFirst ? { ...w.profile, primaryTranscriptId: t.id } : w.profile,
          }),
          isFirst ? [{ kind: "transcript", id: t.id }, { kind: "profile" }] : [{ kind: "transcript", id: t.id }],
        );
        log(`Created transcript “${t.title}”`, `/app/transcripts/${t.id}`);
        return t;
      },
      updateTranscript: (id, fn) =>
        mutate((w) => ({ ...w, transcripts: w.transcripts.map((t) => (t.id === id ? touch(fn(t)) : t)) }), [{ kind: "transcript", id }]),
      deleteTranscript: (id) => {
        const t = wsRef.current.transcripts.find((x) => x.id === id);
        mutate(
          (w) => ({
            ...w,
            transcripts: w.transcripts.filter((x) => x.id !== id),
            versions: w.versions.filter((v) => v.documentId !== id),
            profile: w.profile.primaryTranscriptId === id ? { ...w.profile, primaryTranscriptId: w.transcripts.find((x) => x.id !== id)?.id } : w.profile,
          }),
          [{ kind: "transcript", id, deleted: true }, { kind: "profile" }],
        );
        if (t) log(`Deleted transcript “${t.title}”`);
      },
      duplicateTranscript: (id) => {
        const src = wsRef.current.transcripts.find((x) => x.id === id);
        if (!src) return null;
        const copy = deepClone(src);
        const termMap = new Map<string, string>();
        copy.id = uid();
        copy.title = `${src.title} (copy)`;
        copy.terms = copy.terms.map((term) => {
          const nid = uid();
          termMap.set(term.id, nid);
          return { ...term, id: nid };
        });
        copy.courses = copy.courses.map((c) => ({ ...c, id: uid(), termId: termMap.get(c.termId) ?? c.termId }));
        copy.createdAt = copy.updatedAt = nowIso();
        mutate((w) => ({ ...w, transcripts: [copy, ...w.transcripts] }), [{ kind: "transcript", id: copy.id }]);
        log(`Duplicated transcript “${src.title}”`, `/app/transcripts/${copy.id}`);
        return copy;
      },

      createResume: (input, seed) => {
        const p = wsRef.current.profile;
        const r = { ...newResume({ fullName: p.fullName, email: p.email, ...input }), ...seed };
        mutate((w) => ({ ...w, resumes: [r, ...w.resumes] }), [{ kind: "resume", id: r.id }]);
        log(`Created résumé “${r.title}”`, `/app/resumes/${r.id}`);
        return r;
      },
      updateResume: (id, fn) => mutate((w) => ({ ...w, resumes: w.resumes.map((r) => (r.id === id ? touch(fn(r)) : r)) }), [{ kind: "resume", id }]),
      deleteResume: (id) => {
        const r = wsRef.current.resumes.find((x) => x.id === id);
        mutate((w) => ({ ...w, resumes: w.resumes.filter((x) => x.id !== id), versions: w.versions.filter((v) => v.documentId !== id) }), [
          { kind: "resume", id, deleted: true },
        ]);
        if (r) log(`Deleted résumé “${r.title}”`);
      },
      duplicateResume: (id) => {
        const src = wsRef.current.resumes.find((x) => x.id === id);
        if (!src) return null;
        const copy = deepClone(src);
        copy.id = uid();
        copy.title = `${src.title} (copy)`;
        copy.sections = copy.sections.map((s) => ({ ...s, id: uid(), entries: s.entries.map((e) => ({ ...e, id: uid() })) }));
        copy.createdAt = copy.updatedAt = nowIso();
        mutate((w) => ({ ...w, resumes: [copy, ...w.resumes] }), [{ kind: "resume", id: copy.id }]);
        log(`Duplicated résumé “${src.title}”`, `/app/resumes/${copy.id}`);
        return copy;
      },

      upsertAchievement: (a) =>
        mutate(
          (w) => {
            const exists = w.achievements.some((x) => x.id === a.id);
            const item = { ...a, updatedAt: nowIso() };
            return { ...w, achievements: exists ? w.achievements.map((x) => (x.id === a.id ? item : x)) : [item, ...w.achievements] };
          },
          [{ kind: "achievement", id: a.id }],
        ),
      deleteAchievement: (id) => mutate((w) => ({ ...w, achievements: w.achievements.filter((x) => x.id !== id) }), [{ kind: "achievement", id, deleted: true }]),

      upsertGoal: (g) =>
        mutate(
          (w) => ({ ...w, goals: w.goals.some((x) => x.id === g.id) ? w.goals.map((x) => (x.id === g.id ? g : x)) : [...w.goals, g] }),
          [{ kind: "goal", id: g.id }],
        ),
      deleteGoal: (id) => mutate((w) => ({ ...w, goals: w.goals.filter((x) => x.id !== id) }), [{ kind: "goal", id, deleted: true }]),

      updateDiscovery: (fn) => mutate((w) => ({ ...w, discovery: fn(w.discovery ?? emptyDiscovery()) }), [{ kind: "discovery" }]),

      saveVersion: (type, id, label) => {
        const doc = type === "transcript" ? wsRef.current.transcripts.find((x) => x.id === id) : wsRef.current.resumes.find((x) => x.id === id);
        if (!doc) return;
        const v: DocumentVersion = { id: uid(), documentId: id, documentType: type, label, snapshot: deepClone(doc), createdAt: nowIso() };
        // Keep the 20 most recent versions per document.
        mutate(
          (w) => {
            const mine = [v, ...w.versions.filter((x) => x.documentId === id)].slice(0, 20);
            return { ...w, versions: [...mine, ...w.versions.filter((x) => x.documentId !== id)] };
          },
          [{ kind: "version", id: v.id }],
        );
      },
      deleteVersion: (id) => mutate((w) => ({ ...w, versions: w.versions.filter((x) => x.id !== id) }), [{ kind: "version", id, deleted: true }]),

      log,

      importWorkspace: (incoming) => {
        const changes: Change[] = [
          { kind: "profile" },
          ...incoming.transcripts.map((t) => ({ kind: "transcript" as const, id: t.id })),
          ...incoming.resumes.map((r) => ({ kind: "resume" as const, id: r.id })),
          ...incoming.achievements.map((a) => ({ kind: "achievement" as const, id: a.id })),
          ...incoming.goals.map((g) => ({ kind: "goal" as const, id: g.id })),
        ];
        mutate(
          (w) => ({
            ...w,
            profile: { ...incoming.profile, ...Object.fromEntries(Object.entries(w.profile).filter(([, v]) => v)) , primaryTranscriptId: w.profile.primaryTranscriptId ?? incoming.profile.primaryTranscriptId },
            transcripts: [...incoming.transcripts, ...w.transcripts],
            resumes: [...incoming.resumes, ...w.resumes],
            achievements: [...incoming.achievements, ...w.achievements],
            goals: [...w.goals, ...incoming.goals],
          }),
          changes,
        );
      },

      wipe: async () => {
        if (!store) return;
        pending.current.clear();
        await store.wipe();
        setWs(emptyWorkspace());
      },
    };
  }, [ready, loadError, store, email, ws, saveState, saveError, lastSavedAt, flush, mutate, log]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
