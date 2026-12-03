"use client";
import { Info, Plus, Trash2 } from "lucide-react";
import type { CourseLevel, GradingPolicy, Transcript } from "@/types";
import { COURSE_LEVELS, SEMESTERS } from "@/types";
import {
  computeGpa,
  computeSemesterGpas,
  computeSubjectGpas,
  computeTermGpas,
  describePolicy,
  EXCLUSION_LABELS,
  formatCredits,
  formatGpa,
} from "@/lib/gpa/engine";
import { SCALE_PRESETS } from "@/lib/gpa/scales";
import { Button, IconButton } from "@/components/ui/button";
import { Field, Input, Select, Switch } from "@/components/ui/form";

type Apply = (fn: (t: Transcript) => Transcript, key?: string) => void;

function H({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="mb-3">
      <h3 className="text-[13px] font-semibold text-ink">{children}</h3>
      {hint ? <p className="mt-0.5 text-xs text-slate">{hint}</p> : null}
    </div>
  );
}

export function GradingPanel({ t, apply }: { t: Transcript; apply: Apply }) {
  const p = t.policy;
  const set = (patch: Partial<GradingPolicy>, key?: string) => apply((x) => ({ ...x, policy: { ...x.policy, ...patch } }), key ? `policy:${key}` : undefined);
  const overall = computeGpa(t.courses, p);
  const terms = computeTermGpas(t.terms, t.courses, p).filter((r) => r.courseCount > 0);
  const semesters = computeSemesterGpas(t.terms, t.courses, p);
  const subjects = computeSubjectGpas(t.courses, p);

  return (
    <div className="space-y-9 px-4 py-6 sm:px-6">
      <section>
        <H hint="Shown on the transcript and next to every GPA figure.">Active policy</H>
        <ul className="space-y-1.5 rounded-lg border border-line bg-mist/50 p-3.5 text-[12.5px] leading-relaxed text-ink/80">
          {describePolicy(p).map((l) => (
            <li key={l} className="flex gap-2">
              <Info className="mt-0.5 size-3.5 shrink-0 text-brand" /> {l}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <H hint="Start from a preset, then edit any value. Schools calculate GPA differently; match the policy your school or program uses.">Grading scale</H>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Preset" className="w-72">
            {(id) => (
              <Select
                id={id}
                value={SCALE_PRESETS.some((s) => s.id === p.scaleId) ? p.scaleId : "custom"}
                onChange={(e) => {
                  const preset = SCALE_PRESETS.find((s) => s.id === e.target.value);
                  if (preset) set({ scaleId: preset.id, scaleName: preset.name, scale: preset.scale.map((x) => ({ ...x })) });
                }}
              >
                {SCALE_PRESETS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
                <option value="custom" disabled>
                  Custom
                </option>
              </Select>
            )}
          </Field>
          <Field label="Scale name" className="w-56">
            {(id) => <Input id={id} value={p.scaleName} onChange={(e) => set({ scaleName: e.target.value, scaleId: "custom" }, "name")} />}
          </Field>
        </div>
        <div className="mt-4 overflow-hidden rounded-lg border border-line">
          <table className="w-full text-[13px]">
            <thead className="bg-mist/60 text-left text-[10.5px] uppercase tracking-wider text-slate">
              <tr>
                <th className="px-3 py-2 font-medium">Letter</th>
                <th className="px-3 py-2 font-medium">Minimum %</th>
                <th className="px-3 py-2 font-medium">Quality points</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {p.scale.map((e, i) => {
                const upd = (patch: Partial<typeof e>, k: string) => set({ scaleId: "custom", scale: p.scale.map((x, j) => (j === i ? { ...x, ...patch } : x)) }, `scale:${i}:${k}`);
                return (
                  <tr key={i} className="border-t border-line">
                    <td className="px-2 py-1">
                      <Input aria-label="Letter" value={e.letter} onChange={(ev) => upd({ letter: ev.target.value.toUpperCase() }, "l")} className="w-20" />
                    </td>
                    <td className="px-2 py-1">
                      <Input aria-label="Minimum percent" inputMode="decimal" value={String(e.minPercent)} onChange={(ev) => upd({ minPercent: Number(ev.target.value) || 0 }, "m")} className="w-24" />
                    </td>
                    <td className="px-2 py-1">
                      <Input aria-label="Quality points" inputMode="decimal" value={String(e.points)} onChange={(ev) => upd({ points: Number(ev.target.value) || 0 }, "p")} className="w-24" />
                    </td>
                    <td className="px-1">
                      <IconButton label={`Remove ${e.letter}`} size="xs" onClick={() => set({ scaleId: "custom", scale: p.scale.filter((_, j) => j !== i) })} disabled={p.scale.length <= 2}>
                        <Trash2 />
                      </IconButton>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="border-t border-line px-2 py-1.5">
            <Button variant="ghost" size="xs" onClick={() => set({ scaleId: "custom", scale: [...p.scale, { letter: "", points: 0, minPercent: 0 }] })}>
              <Plus /> Add grade
            </Button>
          </div>
        </div>
      </section>

      <section>
        <H hint="Extra quality points added to passing grades when calculating weighted GPA.">Course level weighting</H>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {COURSE_LEVELS.map((l) => (
            <Field key={l.value} label={l.label}>
              {(id) => (
                <Input
                  id={id}
                  inputMode="decimal"
                  value={String(p.weights[l.value])}
                  onChange={(e) => set({ weights: { ...p.weights, [l.value as CourseLevel]: Math.max(0, Number(e.target.value) || 0) } }, `w:${l.value}`)}
                />
              )}
            </Field>
          ))}
        </div>
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Switch checked={p.weightedCap !== null} onChange={(v) => set({ weightedCap: v ? 5 : null })} label="Cap weighted course points" description="Limits how high a single weighted grade can count." />
            {p.weightedCap !== null ? (
              <Input aria-label="Weighted cap" inputMode="decimal" value={String(p.weightedCap)} onChange={(e) => set({ weightedCap: Number(e.target.value) || 0 }, "cap")} className="w-20" />
            ) : null}
          </div>
          <Switch checked={p.weightFailingGrades} onChange={(v) => set({ weightFailingGrades: v })} label="Apply weighting to failing grades" description="Most schools do not add weight to an F." />
        </div>
      </section>

      <section>
        <H>Special cases</H>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Incomplete courses">
            {(id) => (
              <Select id={id} value={p.incompleteHandling} onChange={(e) => set({ incompleteHandling: e.target.value as GradingPolicy["incompleteHandling"] })}>
                <option value="exclude">Exclude from GPA</option>
                <option value="count_as_zero">Count as 0.0</option>
              </Select>
            )}
          </Field>
          <Field label="Pass/fail courses">
            {(id) => (
              <Select id={id} value={p.passFailHandling} onChange={(e) => set({ passFailHandling: e.target.value as GradingPolicy["passFailHandling"] })}>
                <option value="exclude">Exclude from GPA</option>
                <option value="fail_counts_as_zero">Exclude passes, count fails as 0.0</option>
              </Select>
            )}
          </Field>
          <Field label="Decimal places">
            {(id) => (
              <Select id={id} value={String(p.precision)} onChange={(e) => set({ precision: Number(e.target.value) as 2 | 3 })}>
                <option value="2">2 (3.67)</option>
                <option value="3">3 (3.667)</option>
              </Select>
            )}
          </Field>
          <div className="pt-5">
            <Switch checked={p.includeInProgress} onChange={(v) => set({ includeInProgress: v })} label="Include in-progress grades" description="Credits are never earned until a course is completed." />
          </div>
        </div>
      </section>

      <section>
        <H hint="Cumulative values run through the end of each year.">GPA breakdown</H>
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[520px] text-[12.5px] tabular-nums">
            <thead className="bg-mist/60 text-left text-[10.5px] uppercase tracking-wider text-slate">
              <tr>
                <th className="px-3 py-2 font-medium">Year</th>
                <th className="px-3 py-2 text-right font-medium">Weighted</th>
                <th className="px-3 py-2 text-right font-medium">Unweighted</th>
                <th className="px-3 py-2 text-right font-medium">Credits</th>
                <th className="px-3 py-2 text-right font-medium">Cumulative W / UW</th>
              </tr>
            </thead>
            <tbody>
              {terms.map((r) => (
                <tr key={r.term.id} className="border-t border-line">
                  <td className="px-3 py-1.5">{r.term.label}</td>
                  <td className="px-3 py-1.5 text-right">{formatGpa(r.weighted, p.precision)}</td>
                  <td className="px-3 py-1.5 text-right">{formatGpa(r.unweighted, p.precision)}</td>
                  <td className="px-3 py-1.5 text-right">{formatCredits(r.creditsEarned)}</td>
                  <td className="px-3 py-1.5 text-right text-slate">
                    {formatGpa(r.cumulative.weighted, p.precision)} / {formatGpa(r.cumulative.unweighted, p.precision)}
                  </td>
                </tr>
              ))}
              <tr className="border-t border-line bg-mist/40 font-medium">
                <td className="px-3 py-1.5">Cumulative</td>
                <td className="px-3 py-1.5 text-right">{formatGpa(overall.weighted, p.precision)}</td>
                <td className="px-3 py-1.5 text-right">{formatGpa(overall.unweighted, p.precision)}</td>
                <td className="px-3 py-1.5 text-right">{formatCredits(overall.creditsEarned)}</td>
                <td />
              </tr>
            </tbody>
          </table>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-medium text-ink">By subject</p>
            <table className="w-full text-[12.5px] tabular-nums">
              <tbody>
                {subjects.map((s) => (
                  <tr key={String(s.subject)} className="border-b border-line">
                    <td className="py-1.5">{s.subject}</td>
                    <td className="py-1.5 text-right">{formatGpa(s.unweighted, p.precision)}</td>
                    <td className="py-1.5 text-right text-slate">{formatCredits(s.creditsEarned)} cr</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <p className="mb-2 text-xs font-medium text-ink">By semester</p>
            {semesters.length ? (
              <table className="w-full text-[12.5px] tabular-nums">
                <tbody>
                  {semesters.map((s) => (
                    <tr key={`${s.term.id}-${s.semester}`} className="border-b border-line">
                      <td className="py-1.5">
                        {s.term.label}, {SEMESTERS.find((x) => x.value === s.semester)?.label}
                      </td>
                      <td className="py-1.5 text-right">{formatGpa(s.unweighted, p.precision)}</td>
                      <td className="py-1.5 text-right text-slate">{formatGpa(s.weighted, p.precision)} W</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-xs text-slate">Semester GPA appears when courses are marked with a semester (fall, spring, semester 1 or 2). Full-year courses count in both semesters.</p>
            )}
          </div>
        </div>
      </section>

      <section>
        <H hint="These courses are not part of the GPA calculation.">Excluded from GPA ({overall.excluded.length})</H>
        {overall.excluded.length ? (
          <ul className="divide-y divide-line rounded-lg border border-line text-[12.5px]">
            {overall.excluded.map((e) => (
              <li key={e.course.id} className="flex justify-between gap-3 px-3 py-2">
                <span className="truncate">{e.course.name || "Untitled course"}</span>
                <span className="shrink-0 text-slate">{EXCLUSION_LABELS[e.reason]}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-slate">Every course is included.</p>
        )}
      </section>
    </div>
  );
}
