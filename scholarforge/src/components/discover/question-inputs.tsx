"use client";
/** Input controls for each questionnaire question kind. Presentation only. */
import { useId, useMemo, useState } from "react";
import { motion } from "motion/react";
import { Check, Loader2, Plus, Sparkles, X } from "lucide-react";
import type { Activity, StudentProfile } from "@/lib/scholarships/schema";
import { COLLEGE_STATUS } from "@/lib/scholarships/schema";
import { ACTIVITY_FOLLOW_UP, ACTIVITY_LABELS, US_STATES, type Option } from "@/lib/onboarding/engine";
import { COLLEGE_SUGGESTIONS, MAJOR_SUGGESTIONS } from "@/lib/onboarding/options";
import { mergeActivities, type Extraction } from "@/lib/onboarding/extract";
import { spring } from "@/lib/motion/tokens";
import { cn, uid } from "@/lib/utils";

const field = "h-12 w-full rounded-xl border border-line bg-white px-4 text-[16px] text-ink shadow-[0_1px_2px_rgb(15_23_42/0.04)] outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-slate/70 focus:border-brand/60 focus:ring-4 focus:ring-brand/10";
const label = "mb-1.5 block text-[13px] font-medium text-ink/80";

export function ChoiceList({ options, selected, multi, onPick }: { options: Option[]; selected: string[]; multi?: boolean; onPick: (v: string) => void }) {
  return (
    <div role={multi ? "group" : "radiogroup"} className={cn("grid gap-2", options.length > 6 ? "sm:grid-cols-2" : "")}>
      {options.map((o, i) => {
        const on = selected.includes(o.value);
        return (
          <motion.button
            key={o.value}
            type="button"
            role={multi ? "checkbox" : "radio"}
            aria-checked={on}
            onClick={() => onPick(o.value)}
            whileTap={{ scale: 0.985 }}
            transition={spring.snappy}
            className={cn(
              "group flex min-h-12 items-center gap-3 rounded-xl border px-4 py-3 text-left text-[15px] transition-[border-color,background-color,box-shadow] duration-150",
              on ? "border-brand/50 bg-brand/[0.06] text-navy shadow-[0_0_0_3px_rgb(37_99_235/0.08)]" : "border-line bg-white text-ink hover:border-slate-300",
            )}
          >
            <span className={cn("flex size-5 shrink-0 items-center justify-center border transition-colors duration-150", multi ? "rounded-md" : "rounded-full", on ? "border-brand bg-brand text-white" : "border-slate-300 bg-white")}>
              {on ? (
                <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring.snappy}>
                  <Check className="size-3" strokeWidth={3} />
                </motion.span>
              ) : null}
            </span>
            <span className="min-w-0 flex-1">{o.label}</span>
            {i < 9 ? <span className="hidden text-[11px] text-slate/70 sm:inline">{i + 1}</span> : null}
          </motion.button>
        );
      })}
    </div>
  );
}

export function YearInput({ value, onChange }: { value?: number; onChange: (v: number) => void }) {
  const now = new Date();
  const first = now.getMonth() >= 7 ? now.getFullYear() + 1 : now.getFullYear();
  const years = Array.from({ length: 5 }, (_, i) => first + i);
  return (
    <ChoiceList
      options={years.map((y, i) => ({ value: String(y), label: `${y}`, hint: ["Senior", "Junior", "Sophomore", "Freshman", ""][i] }))}
      selected={value ? [String(value)] : []}
      onPick={(v) => onChange(Number(v))}
    />
  );
}

export function GpaInput({ profile, onChange }: { profile: StudentProfile; onChange: (gpa: StudentProfile["gpa"]) => void }) {
  const id = useId();
  const g = profile.gpa;
  const [text, setText] = useState(g ? String(g.value) : "");
  const scale = g?.scale ?? 4;
  const set = (patch: Partial<NonNullable<StudentProfile["gpa"]>>) => {
    const v = Number(patch.value ?? text);
    if (!Number.isFinite(v) || v <= 0) return onChange(undefined);
    onChange({ value: v, scale: patch.scale ?? scale, weighted: patch.weighted ?? g?.weighted });
  };
  const invalid = text !== "" && (!Number.isFinite(Number(text)) || Number(text) > scale || Number(text) < 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <div>
          <label htmlFor={id} className={label}>GPA</label>
          <input id={id} inputMode="decimal" className={field} placeholder="e.g. 3.8" value={text} aria-invalid={invalid} onChange={(e) => { setText(e.target.value); set({ value: Number(e.target.value) }); }} autoFocus />
        </div>
        <div>
          <span className={label}>Scale</span>
          <div className="flex h-12 rounded-xl border border-line bg-white p-1">
            {[4, 5].map((s) => (
              <button key={s} type="button" aria-pressed={scale === s} onClick={() => set({ scale: s })} className={cn("rounded-lg px-3 text-[14px] transition-colors", scale === s ? "bg-navy text-white" : "text-slate hover:text-ink")}>
                {s}.0
              </button>
            ))}
          </div>
        </div>
      </div>
      {invalid ? <p className="text-[13px] text-red-600">Enter a number between 0 and {scale}.0.</p> : null}
      <label className="flex items-center gap-2.5 text-[14px] text-ink/80">
        <input type="checkbox" className="size-4 accent-[var(--color-brand)]" checked={Boolean(g?.weighted)} onChange={(e) => set({ weighted: e.target.checked })} />
        This GPA is weighted (includes extra points for honors or AP)
      </label>
    </div>
  );
}

export function TestsInput({ profile, onChange }: { profile: StudentProfile; onChange: (t: StudentProfile["tests"]) => void }) {
  const t = profile.tests ?? {};
  const set = (k: "sat" | "act", v: string) => {
    const n = Number(v);
    onChange({ ...t, [k]: v && Number.isFinite(n) ? n : undefined });
  };
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <label className={label} htmlFor="sat">SAT (400–1600)</label>
        <input id="sat" inputMode="numeric" className={field} defaultValue={t.sat ?? ""} onChange={(e) => set("sat", e.target.value)} placeholder="Optional" />
      </div>
      <div>
        <label className={label} htmlFor="act">ACT (1–36)</label>
        <input id="act" inputMode="numeric" className={field} defaultValue={t.act ?? ""} onChange={(e) => set("act", e.target.value)} placeholder="Optional" />
      </div>
    </div>
  );
}

/** Searchable multi-select with free entry. */
export function TagPicker({ values, suggestions, placeholder, onChange, max = 12 }: { values: string[]; suggestions: string[]; placeholder: string; onChange: (v: string[]) => void; max?: number }) {
  const [q, setQ] = useState("");
  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    return suggestions.filter((x) => !values.includes(x) && (!s || x.toLowerCase().includes(s))).slice(0, s ? 8 : 10);
  }, [q, suggestions, values]);
  const add = (v: string) => {
    const t = v.trim();
    if (!t || values.includes(t) || values.length >= max) return;
    onChange([...values, t]);
    setQ("");
  };
  return (
    <div>
      {values.length ? (
        <ul className="mb-3 flex flex-wrap gap-2" aria-label="Selected">
          {values.map((v) => (
            <motion.li key={v} layout initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={spring.snappy} className="flex items-center gap-1 rounded-lg bg-navy py-1 pl-3 pr-1 text-[14px] text-white">
              {v}
              <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((x) => x !== v))} className="rounded p-1 text-white/70 hover:bg-white/10 hover:text-white">
                <X className="size-3.5" />
              </button>
            </motion.li>
          ))}
        </ul>
      ) : null}
      <input
        className={field}
        value={q}
        placeholder={placeholder}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && q.trim()) {
            e.preventDefault();
            e.stopPropagation();
            add(matches[0] && matches[0].toLowerCase().startsWith(q.trim().toLowerCase()) ? matches[0] : q);
          }
        }}
        aria-label={placeholder}
        autoFocus
      />
      <div className="mt-3 flex flex-wrap gap-2">
        {matches.map((m) => (
          <button key={m} type="button" onClick={() => add(m)} className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2.5 py-1.5 text-[13.5px] text-ink/80 transition-colors hover:border-slate-300 hover:text-ink">
            <Plus className="size-3.5 text-slate" /> {m}
          </button>
        ))}
        {q.trim() && !suggestions.some((s) => s.toLowerCase() === q.trim().toLowerCase()) ? (
          <button type="button" onClick={() => add(q)} className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-[13.5px] text-ink">
            <Plus className="size-3.5" /> Add “{q.trim()}”
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function CollegesInput({ profile, onChange }: { profile: StudentProfile; onChange: (c: StudentProfile["colleges"]) => void }) {
  return (
    <TagPicker
      values={profile.colleges.map((c) => c.name)}
      suggestions={COLLEGE_SUGGESTIONS}
      placeholder="Search colleges, or type any school"
      max={20}
      onChange={(names) => onChange(names.map((n) => profile.colleges.find((c) => c.name === n) ?? { name: n }))}
    />
  );
}

export function MajorsInput({ profile, onChange }: { profile: StudentProfile; onChange: (m: string[]) => void }) {
  return <TagPicker values={profile.majors} suggestions={MAJOR_SUGGESTIONS} placeholder="Search fields of study" max={8} onChange={onChange} />;
}

export function StateInput({ value, onChange }: { value?: string; onChange: (v: string | undefined) => void }) {
  return (
    <select aria-label="State" className={field} value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)} autoFocus>
      <option value="">Choose a state</option>
      {US_STATES.map((s) => (
        <option key={s} value={s}>{s}</option>
      ))}
    </select>
  );
}

export function CollegeStatusInput({ value, onPick }: { value?: string; onPick: (v: string) => void }) {
  const labels: Record<(typeof COLLEGE_STATUS)[number], string> = { considering: "Just considering it", applying: "Planning to apply", applied: "Applied", admitted: "Admitted", committed: "Committed / enrolling" };
  return <ChoiceList options={COLLEGE_STATUS.map((s) => ({ value: s, label: labels[s] }))} selected={value ? [value] : []} onPick={onPick} />;
}

/** Category-specific details for one activity. */
export function ActivityInput({ activity, onChange }: { activity: Activity; onChange: (a: Activity) => void }) {
  const f = ACTIVITY_FOLLOW_UP[activity.category];
  const [award, setAward] = useState("");
  const set = (patch: Partial<Activity>) => onChange({ ...activity, ...patch });
  return (
    <div className="space-y-4">
      <div>
        <label className={label} htmlFor="act-name">Name</label>
        <input id="act-name" className={field} value={activity.name} onChange={(e) => set({ name: e.target.value })} placeholder={ACTIVITY_LABELS[activity.category]} autoFocus />
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
        <div>
          <label className={label} htmlFor="act-role">{f.roleLabel}</label>
          <input id="act-role" className={field} value={activity.role ?? ""} onChange={(e) => set({ role: e.target.value || undefined })} placeholder="Optional" />
        </div>
        <div>
          <label className={label} htmlFor="act-years">Years</label>
          <input id="act-years" inputMode="numeric" className={field} value={activity.years ?? ""} onChange={(e) => set({ years: e.target.value ? Math.min(14, Number(e.target.value) || 0) : undefined })} placeholder="—" />
        </div>
      </div>
      {f.showCompetitive ? (
        <div>
          <span className={label}>Highest level you&apos;ve competed or performed at</span>
          <div className="flex flex-wrap gap-2">
            {(["local", "state", "national", "international"] as const).map((lv) => (
              <button key={lv} type="button" aria-pressed={activity.competitive === lv} onClick={() => set({ competitive: activity.competitive === lv ? undefined : lv })} className={cn("h-10 rounded-lg border px-3.5 text-[14px] capitalize transition-colors", activity.competitive === lv ? "border-navy bg-navy text-white" : "border-line bg-white text-ink/80 hover:border-slate-300")}>
                {lv}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {f.showHours ? (
        <div className="max-w-[12rem]">
          <label className={label} htmlFor="act-hours">Hours per week</label>
          <input id="act-hours" inputMode="numeric" className={field} value={activity.hoursPerWeek ?? ""} onChange={(e) => set({ hoursPerWeek: e.target.value ? Number(e.target.value) || 0 : undefined })} placeholder="Optional" />
        </div>
      ) : null}
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-[14px] text-ink/80">
        <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-[var(--color-brand)]" checked={Boolean(activity.leadership)} onChange={(e) => set({ leadership: e.target.checked || undefined })} /> I hold a leadership role</label>
        <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-[var(--color-brand)]" checked={Boolean(activity.founded)} onChange={(e) => set({ founded: e.target.checked || undefined })} /> I started it</label>
      </div>
      <div>
        <label className={label} htmlFor="act-award">Awards or recognition</label>
        <div className="flex gap-2">
          <input id="act-award" className={field} value={award} onChange={(e) => setAward(e.target.value)} placeholder="e.g. State qualifier, 2025" onKeyDown={(e) => { if (e.key === "Enter" && award.trim()) { e.preventDefault(); e.stopPropagation(); set({ awards: [...(activity.awards ?? []), award.trim()] }); setAward(""); } }} />
          <button type="button" className="h-12 shrink-0 rounded-xl border border-line bg-white px-4 text-[14px] text-ink hover:border-slate-300" onClick={() => { if (award.trim()) { set({ awards: [...(activity.awards ?? []), award.trim()] }); setAward(""); } }}>Add</button>
        </div>
        {activity.awards?.length ? (
          <ul className="mt-2 space-y-1 text-[14px] text-ink/80">
            {activity.awards.map((a, i) => (
              <li key={i} className="flex items-center gap-2">
                <Check className="size-3.5 text-brand" /> {a}
                <button type="button" aria-label={`Remove ${a}`} className="text-slate hover:text-ink" onClick={() => set({ awards: activity.awards!.filter((_, j) => j !== i) })}><X className="size-3.5" /></button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

/** Natural-language entry: describe yourself, review what we understood, confirm. */
export function StoryInput({ profile, onConfirm }: { profile: StudentProfile; onConfirm: (p: StudentProfile) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Extraction | null>(null);
  const [source, setSource] = useState<"ai" | "rules" | null>(null);
  const [keep, setKeep] = useState<boolean[]>([]);
  const [error, setError] = useState("");

  const read = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/profile/extract", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "We couldn't read that.");
      setDraft(data.extraction);
      setSource(data.source);
      setKeep(data.extraction.activities.map(() => true));
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't read that.");
    } finally {
      setBusy(false);
    }
  };

  if (draft) {
    return (
      <div>
        <p className="text-[14px] text-slate">
          {draft.activities.length ? "Here's what we understood. Uncheck anything that's wrong; you can add details next." : "We didn't find specific activities in that. You can pick them from a list next."}
        </p>
        <ul className="mt-4 divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
          {draft.activities.map((a, i) => (
            <motion.li key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05, duration: 0.22 }}>
              <label className="flex cursor-pointer items-start gap-3 px-4 py-3">
                <input type="checkbox" className="mt-1 size-4 accent-[var(--color-brand)]" checked={keep[i]} onChange={(e) => setKeep((k) => k.map((x, j) => (j === i ? e.target.checked : x)))} />
                <span className="min-w-0">
                  <span className="block text-[15px] text-ink">{a.name}</span>
                  <span className="block text-[13px] text-slate">
                    {ACTIVITY_LABELS[a.category]}
                    {a.years ? ` · ${a.years} year${a.years === 1 ? "" : "s"}` : ""}
                    {a.founded ? " · You started it" : a.leadership ? " · Leadership" : ""}
                    {a.awards?.length ? ` · ${a.awards.join(", ")}` : ""}
                  </span>
                </span>
              </label>
            </motion.li>
          ))}
        </ul>
        {draft.followUps.length ? (
          <div className="mt-4 rounded-xl bg-ice/60 px-4 py-3 text-[13.5px] text-navy">
            <p className="font-medium">Worth adding if they apply:</p>
            <ul className="mt-1 list-disc pl-5">{draft.followUps.map((q) => <li key={q}>{q}</li>)}</ul>
          </div>
        ) : null}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" className="h-11 rounded-xl bg-navy px-5 text-[14.5px] font-medium text-white transition-transform active:scale-[0.98]" onClick={() => onConfirm({ ...profile, activities: mergeActivities(profile.activities, draft.activities.filter((_, i) => keep[i]), uid), majors: [...new Set([...profile.majors, ...draft.majors])] })}>
            Looks right
          </button>
          <button type="button" className="h-11 px-2 text-[14px] text-slate hover:text-ink" onClick={() => setDraft(null)}>Edit my description</button>
          <span className="ml-auto text-[12px] text-slate">{source === "ai" ? "Read with AI, from your words only" : "Read on this page with simple rules"}</span>
        </div>
      </div>
    );
  }

  return (
    <div>
      <textarea
        className={cn(field, "h-36 resize-none py-3 leading-relaxed")}
        value={text}
        maxLength={2000}
        onChange={(e) => setText(e.target.value)}
        placeholder="e.g. I've competed in speech and debate for five years, started an investment club, volunteered with children, and played tennis."
        aria-label="Describe your activities"
        autoFocus
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && text.trim().length > 2) {
            e.preventDefault();
            e.stopPropagation();
            void read();
          }
        }}
      />
      {error ? <p className="mt-2 text-[13px] text-red-600">{error}</p> : null}
      <div className="mt-3 flex items-center gap-3">
        <button type="button" disabled={busy || text.trim().length < 3} onClick={read} className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-5 text-[14.5px] font-medium text-white transition-[transform,opacity] active:scale-[0.98] disabled:opacity-40">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} {busy ? "Reading…" : "Read my description"}
        </button>
        <span className="text-[12px] text-slate">Nothing is saved unless you choose to. Don&apos;t include names or contact details.</span>
      </div>
    </div>
  );
}
