"use client";
/**
 * Persistence adapters.
 *
 *  - LocalStore keeps the workspace in this browser's localStorage. It is used when
 *    Supabase is not configured, so the full product works without any backend.
 *  - SupabaseStore writes normalized rows to PostgreSQL. Row Level Security on every
 *    table limits each user to their own data.
 *
 * The workspace provider calls `persist(change, workspace)` after each (debounced) edit.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AcademicTerm,
  Achievement,
  ActivityEvent,
  Course,
  DocumentVersion,
  Goal,
  Profile,
  Resume,
  ResumeSection,
  Transcript,
  Workspace,
} from "@/types";
import { emptyWorkspace } from "./factories";
import { discoveryStateSchema } from "@/lib/scholarships/schema";
import { defaultPolicy } from "@/lib/gpa/scales";

export type Change =
  | { kind: "profile" }
  | { kind: "transcript"; id: string; deleted?: boolean }
  | { kind: "resume"; id: string; deleted?: boolean }
  | { kind: "achievement"; id: string; deleted?: boolean }
  | { kind: "goal"; id: string; deleted?: boolean }
  | { kind: "version"; id: string; deleted?: boolean }
  | { kind: "activity"; id: string }
  | { kind: "discovery" };

export interface WorkspaceStore {
  mode: "local" | "cloud" | "demo";
  load(): Promise<Workspace>;
  persist(change: Change, ws: Workspace): Promise<void>;
  /** Synchronous save for page unload, where async work can't finish. Local mode only. */
  persistSync?(ws: Workspace): void;
  /** Removes every record the user owns. */
  wipe(): Promise<void>;
}

/* ------------------------------------------------------------------ */
/* Local                                                               */
/* ------------------------------------------------------------------ */

const KEY = "scholarforge.workspace.v1";

export function migrateWorkspace(raw: unknown): Workspace {
  const base = emptyWorkspace();
  if (!raw || typeof raw !== "object") return base;
  const ws = { ...base, ...(raw as Partial<Workspace>) };
  // Fill policy fields introduced after a workspace was first saved.
  ws.transcripts = (ws.transcripts ?? []).map((t) => ({ ...t, policy: { ...defaultPolicy(), ...t.policy } }));
  if (ws.discovery) {
    const d = discoveryStateSchema.safeParse(ws.discovery);
    ws.discovery = d.success ? d.data : undefined;
  }
  return ws;
}

export class LocalStore implements WorkspaceStore {
  mode = "local" as const;

  async load(): Promise<Workspace> {
    if (typeof window === "undefined") return emptyWorkspace();
    try {
      const raw = window.localStorage.getItem(KEY);
      return raw ? migrateWorkspace(JSON.parse(raw)) : emptyWorkspace();
    } catch {
      return emptyWorkspace();
    }
  }

  async persist(_change: Change, ws: Workspace): Promise<void> {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(ws));
    } catch (e) {
      // Most likely the storage quota (large logos). Surface a helpful message.
      throw new Error(
        e instanceof DOMException && e.name === "QuotaExceededError"
          ? "Browser storage is full. Remove a large school logo or old versions and try again."
          : "Could not save to browser storage.",
      );
    }
  }

  persistSync(ws: Workspace): void {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(ws));
    } catch {
      // Storage full or unavailable; the save indicator already reports errors.
    }
  }

  async wipe(): Promise<void> {
    window.localStorage.removeItem(KEY);
  }
}

/* ------------------------------------------------------------------ */
/* Demo                                                                */
/* ------------------------------------------------------------------ */

const DEMO_KEY = "scholarforge.demo.v1";
export const DEMO_COOKIE = "sf_demo";

export function isDemoSession(): boolean {
  return typeof document !== "undefined" && document.cookie.split("; ").some((c) => c === `${DEMO_COOKIE}=1`);
}

/** Clears the sample workspace and the demo cookie. */
export function endDemoSession() {
  try {
    window.sessionStorage.removeItem(DEMO_KEY);
  } catch {}
  document.cookie = `${DEMO_COOKIE}=; Max-Age=0; path=/; SameSite=Lax`;
}

/**
 * Sample workspace for visitors exploring before they sign up. Data is fictional,
 * lives only in this tab's sessionStorage and never touches the user's real
 * workspace or the server.
 */
export class DemoStore implements WorkspaceStore {
  mode = "demo" as const;
  constructor(private seed: () => Workspace) {}

  async load(): Promise<Workspace> {
    try {
      const raw = window.sessionStorage.getItem(DEMO_KEY);
      if (raw) return migrateWorkspace(JSON.parse(raw));
    } catch {}
    const ws = this.seed();
    this.persistSync(ws);
    return ws;
  }

  async persist(_change: Change, ws: Workspace): Promise<void> {
    this.persistSync(ws);
  }

  persistSync(ws: Workspace): void {
    try {
      window.sessionStorage.setItem(DEMO_KEY, JSON.stringify(ws));
    } catch {}
  }

  async wipe(): Promise<void> {
    window.sessionStorage.removeItem(DEMO_KEY);
  }
}

/* ------------------------------------------------------------------ */
/* Supabase                                                            */
/* ------------------------------------------------------------------ */

type Row = Record<string, unknown>;

function nn<T>(v: T | null | undefined): T | undefined {
  return v === null ? undefined : v;
}

export class SupabaseStore implements WorkspaceStore {
  mode = "cloud" as const;
  constructor(private sb: SupabaseClient, private userId: string, private email?: string) {}

  private async q<T = Row[]>(p: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
    const { data, error } = await p;
    if (error) throw new Error(error.message);
    return data as T;
  }

  async load(): Promise<Workspace> {
    const uid = this.userId;
    const sel = (table: string, order = "created_at") =>
      this.q(this.sb.from(table).select("*").eq("user_id", uid).order(order, { ascending: true }));

    const [profileRows, schools, transcripts, terms, courses, resumes, sections, achievements, goals, versions, activity] =
      await Promise.all([
        this.q(this.sb.from("profiles").select("*").eq("id", uid)),
        sel("schools"),
        sel("transcripts", "updated_at"),
        sel("academic_terms", "position"),
        sel("transcript_courses", "position"),
        sel("resumes", "updated_at"),
        sel("resume_sections", "position"),
        sel("achievements"),
        sel("goals"),
        this.q(this.sb.from("document_versions").select("*").eq("user_id", uid).order("created_at", { ascending: false }).limit(100)),
        this.q(this.sb.from("activity_log").select("*").eq("user_id", uid).order("created_at", { ascending: false }).limit(30)),
      ]);
    // Older databases may not have run migration 0003 yet; treat that as "no discovery data".
    const discoveryRows = await this.q(this.sb.from("student_discovery").select("data").eq("user_id", uid)).catch(() => [] as Row[]);
    const discoveryParsed = discoveryStateSchema.safeParse((discoveryRows as Row[])[0]?.data);

    const p = (profileRows as Row[])[0] ?? {};
    const profile: Profile = {
      fullName: (p.full_name as string) ?? "",
      preferredName: nn(p.preferred_name as string),
      graduationYear: nn(p.graduation_year as string),
      schoolName: nn(p.school_name as string),
      schoolType: nn(p.school_type as Profile["schoolType"]),
      primaryTranscriptId: nn(p.primary_transcript_id as string),
      email: this.email,
    };

    const schoolById = new Map((schools as Row[]).map((s) => [s.id as string, s]));

    const ws: Workspace = {
      version: 1,
      profile,
      transcripts: (transcripts as Row[]).reverse().map((t) => {
        const s = schoolById.get(t.school_id as string) ?? {};
        return {
          id: t.id as string,
          title: t.title as string,
          status: t.status as Transcript["status"],
          issuer: t.issuer as Transcript["issuer"],
          student: t.student as Transcript["student"],
          school: {
            name: (s.name as string) ?? "",
            type: ((s.type as string) ?? "homeschool") as Transcript["school"]["type"],
            address: nn(s.address as string),
            phone: nn(s.phone as string),
            email: nn(s.email as string),
            ceebCode: nn(s.ceeb_code as string),
            administratorName: nn(s.administrator_name as string),
            administratorTitle: nn(s.administrator_title as string),
          },
          terms: (terms as Row[])
            .filter((r) => r.transcript_id === t.id)
            .map((r): AcademicTerm => ({ id: r.id as string, kind: r.kind as AcademicTerm["kind"], label: r.label as string, schoolYear: r.school_year as string })),
          courses: (courses as Row[])
            .filter((r) => r.transcript_id === t.id)
            .map(
              (r): Course => ({
                id: r.id as string,
                termId: r.term_id as string,
                name: r.name as string,
                subject: r.subject as string,
                grade: r.grade as string,
                status: r.status as Course["status"],
                creditsAttempted: Number(r.credits_attempted),
                creditsEarned: Number(r.credits_earned),
                level: r.level as Course["level"],
                semester: r.semester as Course["semester"],
                institution: nn(r.institution as string),
                notes: nn(r.notes as string),
              }),
            ),
          policy: { ...defaultPolicy(), ...(t.grading_policy as object) },
          appearance: t.appearance as Transcript["appearance"],
          visibility: t.visibility as Transcript["visibility"],
          testScores: (t.test_scores as Transcript["testScores"]) ?? [],
          honors: (t.honors as Transcript["honors"]) ?? [],
          requirements: (t.requirements as Transcript["requirements"]) ?? [],
          signatureLines: (t.signature_lines as Transcript["signatureLines"]) ?? [],
          logoDataUrl: nn(t.logo_data_url as string),
          createdAt: t.created_at as string,
          updatedAt: t.updated_at as string,
        };
      }),
      resumes: (resumes as Row[]).reverse().map((r) => ({
        id: r.id as string,
        title: r.title as string,
        purpose: r.purpose as Resume["purpose"],
        contact: r.contact as Resume["contact"],
        contactVisibility: r.contact_visibility as Resume["contactVisibility"],
        appearance: r.appearance as Resume["appearance"],
        sections: (sections as Row[])
          .filter((s) => s.resume_id === r.id)
          .map(
            (s): ResumeSection => ({
              id: s.id as string,
              type: s.type as ResumeSection["type"],
              title: s.title as string,
              visible: Boolean(s.visible),
              text: nn(s.body as string),
              entries: (s.entries as ResumeSection["entries"]) ?? [],
            }),
          ),
        createdAt: r.created_at as string,
        updatedAt: r.updated_at as string,
      })),
      achievements: (achievements as Row[]).map(
        (a): Achievement => ({
          id: a.id as string,
          title: a.title as string,
          category: a.category as Achievement["category"],
          organization: nn(a.organization as string),
          position: nn(a.position as string),
          startDate: nn(a.start_date as string),
          endDate: nn(a.end_date as string),
          current: Boolean(a.is_current),
          hoursPerWeek: a.hours_per_week == null ? undefined : Number(a.hours_per_week),
          weeksPerYear: a.weeks_per_year == null ? undefined : Number(a.weeks_per_year),
          totalHours: a.total_hours == null ? undefined : Number(a.total_hours),
          description: nn(a.description as string),
          bullets: (a.bullets as string[]) ?? [],
          link: nn(a.link as string),
          createdAt: a.created_at as string,
          updatedAt: a.updated_at as string,
        }),
      ),
      goals: (goals as Row[]).map((g): Goal => ({ id: g.id as string, title: g.title as string, dueDate: nn(g.due_date as string), done: Boolean(g.done) })),
      versions: (versions as Row[]).map(
        (v): DocumentVersion => ({
          id: v.id as string,
          documentId: v.document_id as string,
          documentType: v.document_type as DocumentVersion["documentType"],
          label: v.label as string,
          snapshot: v.snapshot as DocumentVersion["snapshot"],
          createdAt: v.created_at as string,
        }),
      ),
      activity: (activity as Row[]).map(
        (e): ActivityEvent => ({ id: e.id as string, message: e.message as string, href: nn(e.href as string), createdAt: e.created_at as string }),
      ),
      discovery: discoveryParsed.success ? discoveryParsed.data : undefined,
    };
    return ws;
  }

  /** Upserts the given rows and deletes siblings that no longer exist. */
  private async syncChildren(table: string, parentKey: string, parentId: string, rows: Row[]) {
    const ids = rows.map((r) => r.id as string);
    let del = this.sb.from(table).delete().eq(parentKey, parentId).eq("user_id", this.userId);
    if (ids.length) del = del.not("id", "in", `(${ids.join(",")})`);
    await this.q(del);
    if (rows.length) await this.q(this.sb.from(table).upsert(rows));
  }

  async persist(change: Change, ws: Workspace): Promise<void> {
    const user_id = this.userId;
    switch (change.kind) {
      case "discovery": {
        if (ws.discovery) await this.q(this.sb.from("student_discovery").upsert({ user_id, data: ws.discovery, updated_at: new Date().toISOString() }));
        return;
      }
      case "profile": {
        const p = ws.profile;
        await this.q(
          this.sb.from("profiles").upsert({
            id: user_id,
            full_name: p.fullName,
            preferred_name: p.preferredName ?? null,
            graduation_year: p.graduationYear ?? null,
            school_name: p.schoolName ?? null,
            school_type: p.schoolType ?? null,
            primary_transcript_id: p.primaryTranscriptId ?? null,
          }),
        );
        return;
      }
      case "transcript": {
        if (change.deleted) {
          await this.q(this.sb.from("transcripts").delete().eq("id", change.id).eq("user_id", user_id));
          await this.q(this.sb.from("schools").delete().eq("id", change.id).eq("user_id", user_id));
          await this.q(this.sb.from("document_versions").delete().eq("document_id", change.id).eq("user_id", user_id));
          return;
        }
        const t = ws.transcripts.find((x) => x.id === change.id);
        if (!t) return;
        // One school record per transcript, sharing the transcript's id.
        await this.q(
          this.sb.from("schools").upsert({
            id: t.id,
            user_id,
            name: t.school.name,
            type: t.school.type,
            address: t.school.address ?? null,
            phone: t.school.phone ?? null,
            email: t.school.email ?? null,
            ceeb_code: t.school.ceebCode ?? null,
            administrator_name: t.school.administratorName ?? null,
            administrator_title: t.school.administratorTitle ?? null,
          }),
        );
        await this.q(
          this.sb.from("transcripts").upsert({
            id: t.id,
            user_id,
            school_id: t.id,
            title: t.title,
            status: t.status,
            issuer: t.issuer,
            student: t.student,
            grading_policy: t.policy,
            appearance: t.appearance,
            visibility: t.visibility,
            test_scores: t.testScores,
            honors: t.honors,
            requirements: t.requirements,
            signature_lines: t.signatureLines,
            logo_data_url: t.logoDataUrl ?? null,
          }),
        );
        await this.syncChildren(
          "academic_terms",
          "transcript_id",
          t.id,
          t.terms.map((term, i) => ({ id: term.id, user_id, transcript_id: t.id, kind: term.kind, label: term.label, school_year: term.schoolYear, position: i })),
        );
        await this.syncChildren(
          "transcript_courses",
          "transcript_id",
          t.id,
          t.courses.map((c, i) => ({
            id: c.id,
            user_id,
            transcript_id: t.id,
            term_id: c.termId,
            name: c.name,
            subject: c.subject,
            grade: c.grade,
            status: c.status,
            credits_attempted: c.creditsAttempted,
            credits_earned: c.creditsEarned,
            level: c.level,
            semester: c.semester,
            institution: c.institution ?? null,
            notes: c.notes ?? null,
            position: i,
          })),
        );
        return;
      }
      case "resume": {
        if (change.deleted) {
          await this.q(this.sb.from("resumes").delete().eq("id", change.id).eq("user_id", user_id));
          await this.q(this.sb.from("document_versions").delete().eq("document_id", change.id).eq("user_id", user_id));
          return;
        }
        const r = ws.resumes.find((x) => x.id === change.id);
        if (!r) return;
        await this.q(
          this.sb.from("resumes").upsert({
            id: r.id,
            user_id,
            title: r.title,
            purpose: r.purpose,
            contact: r.contact,
            contact_visibility: r.contactVisibility,
            appearance: r.appearance,
          }),
        );
        await this.syncChildren(
          "resume_sections",
          "resume_id",
          r.id,
          r.sections.map((s, i) => ({ id: s.id, user_id, resume_id: r.id, type: s.type, title: s.title, visible: s.visible, body: s.text ?? null, entries: s.entries, position: i })),
        );
        return;
      }
      case "achievement": {
        if (change.deleted) {
          await this.q(this.sb.from("achievements").delete().eq("id", change.id).eq("user_id", user_id));
          return;
        }
        const a = ws.achievements.find((x) => x.id === change.id);
        if (!a) return;
        await this.q(
          this.sb.from("achievements").upsert({
            id: a.id,
            user_id,
            title: a.title,
            category: a.category,
            organization: a.organization ?? null,
            position: a.position ?? null,
            start_date: a.startDate ?? null,
            end_date: a.endDate ?? null,
            is_current: Boolean(a.current),
            hours_per_week: a.hoursPerWeek ?? null,
            weeks_per_year: a.weeksPerYear ?? null,
            total_hours: a.totalHours ?? null,
            description: a.description ?? null,
            bullets: a.bullets,
            link: a.link ?? null,
          }),
        );
        return;
      }
      case "goal": {
        if (change.deleted) {
          await this.q(this.sb.from("goals").delete().eq("id", change.id).eq("user_id", user_id));
          return;
        }
        const g = ws.goals.find((x) => x.id === change.id);
        if (!g) return;
        await this.q(this.sb.from("goals").upsert({ id: g.id, user_id, title: g.title, due_date: g.dueDate || null, done: g.done }));
        return;
      }
      case "version": {
        if (change.deleted) {
          await this.q(this.sb.from("document_versions").delete().eq("id", change.id).eq("user_id", user_id));
          return;
        }
        const v = ws.versions.find((x) => x.id === change.id);
        if (!v) return;
        await this.q(
          this.sb.from("document_versions").insert({ id: v.id, user_id, document_id: v.documentId, document_type: v.documentType, label: v.label, snapshot: v.snapshot }),
        );
        return;
      }
      case "activity": {
        const e = ws.activity.find((x) => x.id === change.id);
        if (!e) return;
        await this.q(this.sb.from("activity_log").insert({ id: e.id, user_id, message: e.message, href: e.href ?? null }));
        return;
      }
    }
  }

  async wipe(): Promise<void> {
    await this.q(this.sb.rpc("delete_own_account"));
  }
}
