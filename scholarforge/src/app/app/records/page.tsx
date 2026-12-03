"use client";
import { useMemo, useState } from "react";
import { ArrowUpRight, BookOpen, Plus, Search } from "lucide-react";
import { COURSE_LEVELS, SEMESTERS } from "@/types";
import { useWorkspace } from "@/lib/data/workspace-context";
import { computeGpa, computeGraduationProgress, computeSubjectGpas, computeTermGpas, evaluateCourse, formatCredits, formatGpa, EXCLUSION_LABELS } from "@/lib/gpa/engine";
import { EmptyState, PageContainer, PageHeader, Panel, SectionTitle, StatTile } from "@/components/app/page";
import { TopbarSlot } from "@/components/app/shell";
import { GpaChart } from "@/components/app/gpa-chart";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { useRouter } from "next/navigation";
import { formatMonth } from "@/lib/utils";

export default function RecordsPage() {
  const router = useRouter();
  const { ws, createTranscript } = useWorkspace();
  const [selected, setSelected] = useState<string | undefined>(undefined);
  const t = ws.transcripts.find((x) => x.id === (selected ?? ws.profile.primaryTranscriptId)) ?? ws.transcripts[0];
  const [q, setQ] = useState("");
  const [subject, setSubject] = useState("all");

  const data = useMemo(() => {
    if (!t) return null;
    return {
      gpa: computeGpa(t.courses, t.policy),
      terms: computeTermGpas(t.terms, t.courses, t.policy),
      subjects: computeSubjectGpas(t.courses, t.policy),
      grad: computeGraduationProgress(t.courses, t.requirements, t.policy),
    };
  }, [t]);

  if (!t || !data)
    return (
      <>
        <TopbarSlot>
          <span className="text-[13px] font-medium text-ink">Academic Records</span>
        </TopbarSlot>
        <PageContainer>
          <PageHeader title="Academic Records" description="Every course, grade and credit in one place." />
          <EmptyState icon={BookOpen} title="No academic records yet" description="Records come from your transcripts. Create one or import courses from a CSV or PDF.">
            <Button variant="dark" onClick={() => router.push(`/app/transcripts/${createTranscript().id}`)}>
              <Plus /> New transcript
            </Button>
            <ButtonLink href="/app/transcripts?import=1" variant="secondary">
              Import records
            </ButtonLink>
          </EmptyState>
        </PageContainer>
      </>
    );

  const termOf = new Map(t.terms.map((x) => [x.id, x]));
  const s = q.trim().toLowerCase();
  const courses = t.courses
    .filter((c) => subject === "all" || c.subject === subject)
    .filter((c) => !s || c.name.toLowerCase().includes(s) || c.grade.toLowerCase() === s)
    .sort((a, b) => t.terms.findIndex((x) => x.id === a.termId) - t.terms.findIndex((x) => x.id === b.termId));
  const p = t.policy.precision;

  return (
    <>
      <TopbarSlot>
        <span className="text-[13px] font-medium text-ink">Academic Records</span>
      </TopbarSlot>
      <PageContainer wide>
        <PageHeader
          title="Academic Records"
          description={`Calculated from “${t.title}” under its grading policy (${t.policy.scaleName}).`}
          actions={
            <>
              {ws.transcripts.length > 1 ? (
                <Select aria-label="Transcript" value={t.id} onChange={(e) => setSelected(e.target.value)} className="h-8 w-52">
                  {ws.transcripts.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.title}
                    </option>
                  ))}
                </Select>
              ) : null}
              <ButtonLink href={`/app/transcripts/${t.id}`} variant="secondary" size="sm">
                Edit transcript <ArrowUpRight />
              </ButtonLink>
            </>
          }
        />
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-5">
          <StatTile label="Weighted GPA" value={formatGpa(data.gpa.weighted, p)} />
          <StatTile label="Unweighted GPA" value={formatGpa(data.gpa.unweighted, p)} />
          <StatTile label="Credits earned" value={formatCredits(data.gpa.creditsEarned)} hint={`of ${formatCredits(data.gpa.creditsAttempted)} attempted`} />
          <StatTile label="Courses" value={t.courses.length} hint={`${data.gpa.includedCount} in GPA`} />
          <StatTile label="Graduation requirements" value={data.grad.requiredTotal ? `${Math.round(data.grad.percent * 100)}%` : "—"} hint={data.grad.requiredTotal ? `${formatCredits(data.grad.appliedTotal)} of ${formatCredits(data.grad.requiredTotal)} credits` : "None set"} />
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
          <section>
            <SectionTitle>GPA by year</SectionTitle>
            <Panel className="p-4">
              <GpaChart rows={data.terms} precision={p} />
            </Panel>
            <div className="mt-3 overflow-x-auto rounded-lg border border-line bg-white">
              <table className="w-full min-w-[480px] text-[13px]">
                <caption className="sr-only">GPA by year</caption>
                <thead className="bg-mist/60 text-left text-[11px] uppercase tracking-wider text-slate">
                  <tr>
                    <th className="px-3 py-2 font-medium">Year</th>
                    <th className="px-3 py-2 text-right font-medium">Weighted</th>
                    <th className="px-3 py-2 text-right font-medium">Unweighted</th>
                    <th className="px-3 py-2 text-right font-medium">Cumulative W</th>
                    <th className="px-3 py-2 text-right font-medium">Credits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line tabular-nums">
                  {data.terms.map((r) => (
                    <tr key={r.term.id}>
                      <td className="px-3 py-2 text-ink">
                        {r.term.label} <span className="text-slate">{r.term.schoolYear}</span>
                      </td>
                      <td className="px-3 py-2 text-right">{formatGpa(r.weighted, p)}</td>
                      <td className="px-3 py-2 text-right">{formatGpa(r.unweighted, p)}</td>
                      <td className="px-3 py-2 text-right">{formatGpa(r.cumulative.weighted, p)}</td>
                      <td className="px-3 py-2 text-right">{formatCredits(r.creditsEarned)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="space-y-8">
            <div>
              <SectionTitle>By subject</SectionTitle>
              <Panel className="divide-y divide-line">
                {data.subjects.map((x) => (
                  <div key={String(x.subject)} className="flex items-center justify-between px-4 py-2 text-[13px]">
                    <span className="text-ink">{String(x.subject)}</span>
                    <span className="tabular-nums text-slate">
                      {formatCredits(x.creditsEarned)} cr · {formatGpa(x.unweighted, p)} UW
                    </span>
                  </div>
                ))}
                {data.subjects.length === 0 ? <p className="px-4 py-6 text-center text-[13px] text-slate">No courses yet.</p> : null}
              </Panel>
            </div>
            {data.grad.items.length ? (
              <div>
                <SectionTitle>Graduation requirements</SectionTitle>
                <Panel className="space-y-3 p-4">
                  {data.grad.items.map((i) => (
                    <div key={i.requirement.id}>
                      <div className="flex justify-between text-xs">
                        <span className="text-ink">{String(i.requirement.subject)}</span>
                        <span className="tabular-nums text-slate">
                          {formatCredits(i.earned)} / {formatCredits(i.requirement.required)}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={String(i.requirement.subject)} aria-valuemin={0} aria-valuemax={i.requirement.required} aria-valuenow={i.earned}>
                        <div className={i.complete ? "h-full rounded-full bg-emerald-500" : "h-full rounded-full bg-brand"} style={{ width: `${Math.min(100, (i.earned / Math.max(i.requirement.required, 0.0001)) * 100)}%` }} />
                      </div>
                    </div>
                  ))}
                </Panel>
              </div>
            ) : null}
            {t.testScores.length ? (
              <div>
                <SectionTitle>Test scores</SectionTitle>
                <Panel className="divide-y divide-line">
                  {t.testScores.map((x) => (
                    <div key={x.id} className="flex items-center justify-between px-4 py-2 text-[13px]">
                      <span className="text-ink">
                        {x.name} <span className="text-slate">{x.date ? formatMonth(x.date) : ""}</span>
                      </span>
                      <span className="font-medium tabular-nums text-navy">{x.score}</span>
                    </div>
                  ))}
                </Panel>
              </div>
            ) : null}
          </section>
        </div>

        <section className="mt-10">
          <SectionTitle>All courses</SectionTitle>
          <div className="mb-3 flex flex-wrap gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate" />
              <Input aria-label="Search courses" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search courses" className="h-8 w-56 pl-8" />
            </div>
            <Select aria-label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="h-8 w-48">
              <option value="all">All subjects</option>
              {Array.from(new Set(t.courses.map((c) => c.subject))).map((x) => (
                <option key={String(x)} value={String(x)}>
                  {String(x)}
                </option>
              ))}
            </Select>
          </div>
          <div className="overflow-x-auto rounded-lg border border-line bg-white">
            <table className="w-full min-w-[760px] text-[13px]">
              <caption className="sr-only">Courses</caption>
              <thead className="bg-mist/60 text-left text-[11px] uppercase tracking-wider text-slate">
                <tr>
                  <th className="px-3 py-2 font-medium">Course</th>
                  <th className="px-3 py-2 font-medium">Year</th>
                  <th className="px-3 py-2 font-medium">Subject</th>
                  <th className="px-3 py-2 font-medium">Level</th>
                  <th className="px-3 py-2 font-medium">Term</th>
                  <th className="px-3 py-2 text-right font-medium">Grade</th>
                  <th className="px-3 py-2 text-right font-medium">Credits</th>
                  <th className="px-3 py-2 text-right font-medium">Points (W)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {courses.map((c) => {
                  const ev = evaluateCourse(c, t.policy);
                  return (
                    <tr key={c.id} className="hover:bg-mist/40">
                      <td className="px-3 py-2 text-ink">
                        {c.name || <span className="text-slate">Untitled</span>}
                        {c.institution ? <span className="block text-[11.5px] text-slate">{c.institution}</span> : null}
                      </td>
                      <td className="px-3 py-2 text-slate">{termOf.get(c.termId)?.label}</td>
                      <td className="px-3 py-2 text-slate">{String(c.subject)}</td>
                      <td className="px-3 py-2 text-slate">{COURSE_LEVELS.find((l) => l.value === c.level)?.label}</td>
                      <td className="px-3 py-2 text-slate">{SEMESTERS.find((x) => x.value === c.semester)?.label}</td>
                      <td className="px-3 py-2 text-right font-medium text-ink">{c.grade || "—"}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate">
                        {formatCredits(c.creditsEarned)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums" title={ev.reason ? EXCLUSION_LABELS[ev.reason] : undefined}>
                        {ev.included ? ev.weightedPoints?.toFixed(2) : <span className="text-xs text-slate">Excluded</span>}
                      </td>
                    </tr>
                  );
                })}
                {courses.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-8 text-center text-slate">
                      No courses match.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      </PageContainer>
    </>
  );
}
