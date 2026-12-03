"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { motion } from "motion/react";
import { ArrowRight, Circle, CircleCheck, FilePlus2, FileText, Plus, ScrollText, Sparkles, Trash2, Upload } from "lucide-react";
import { useWorkspace } from "@/lib/data/workspace-context";
import { computeGpa, computeGraduationProgress, computeTermGpas, formatCredits, formatGpa } from "@/lib/gpa/engine";
import { PageContainer, Panel, SectionTitle, StatTile } from "@/components/app/page";
import { TopbarSlot } from "@/components/app/shell";
import { GpaChart } from "@/components/app/gpa-chart";
import { ProgressRing } from "@/components/marketing/widgets";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { SCHOOL_TYPES, type SchoolType } from "@/types";
import { sampleWorkspace } from "@/lib/data/sample";
import { firstName, relativeTime, uid } from "@/lib/utils";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function OverviewPage() {
  const { ws } = useWorkspace();
  const empty = !ws.profile.fullName && ws.transcripts.length === 0 && ws.resumes.length === 0 && ws.achievements.length === 0;
  return (
    <>
      <TopbarSlot>
        <span className="text-[13px] font-medium text-ink">Overview</span>
      </TopbarSlot>
      {empty ? <Onboarding /> : <Dashboard />}
    </>
  );
}

function Onboarding() {
  const { updateProfile, importWorkspace, createTranscript } = useWorkspace();
  const router = useRouter();
  const [name, setName] = useState("");
  const [year, setYear] = useState("");
  const [school, setSchool] = useState("");
  const [type, setType] = useState<SchoolType>("homeschool");
  const [error, setError] = useState("");

  const start = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Enter the student's name to continue.");
    if (year && !/^\d{4}$/.test(year)) return setError("Graduation year should be four digits, for example 2027.");
    updateProfile({ fullName: name.trim(), graduationYear: year, schoolName: school.trim(), schoolType: type });
    const t = createTranscript({ studentName: name.trim(), graduationYear: year, schoolName: school.trim() });
    router.push(`/app/transcripts/${t.id}`);
  };

  return (
    <PageContainer className="max-w-3xl">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <p className="text-[13px] font-medium text-brand">Welcome to ScholarForge</p>
        <h1 className="mt-2 font-display text-[44px] leading-[1.02] tracking-[-0.02em] text-navy">Let&apos;s start with the basics.</h1>
        <p className="mt-3 max-w-lg text-[14.5px] text-slate">
          These details fill in your first transcript. Only the name is required, and you can change everything later.
        </p>
        <form onSubmit={start} className="mt-8 grid gap-4 rounded-xl border border-line bg-white p-6 sm:grid-cols-2" noValidate>
          <Field label="Student's full name" className="sm:col-span-2" error={error || undefined}>
            {(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="e.g. Jordan Lee" data-autofocus />}
          </Field>
          <Field label="Graduation year" optional>
            {(id) => <Input id={id} value={year} onChange={(e) => setYear(e.target.value)} inputMode="numeric" placeholder="2027" maxLength={4} />}
          </Field>
          <Field label="School type">
            {(id) => (
              <Select id={id} value={type} onChange={(e) => setType(e.target.value as SchoolType)}>
                {SCHOOL_TYPES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="School name" optional className="sm:col-span-2" hint="Homeschool families often use a family school name.">
            {(id) => <Input id={id} value={school} onChange={(e) => setSchool(e.target.value)} placeholder="e.g. Lee Family Academy" />}
          </Field>
          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
            <Button
              variant="ghost"
              onClick={() => {
                importWorkspace(sampleWorkspace());
              }}
            >
              Explore with sample data instead
            </Button>
            <Button type="submit" variant="dark">
              Create my first transcript <ArrowRight />
            </Button>
          </div>
        </form>
        <p className="mt-4 text-xs text-slate">Sample data uses a fictional student and can be deleted at any time.</p>
      </motion.div>
    </PageContainer>
  );
}

function Dashboard() {
  const { ws, createTranscript, createResume, upsertGoal, deleteGoal } = useWorkspace();
  const router = useRouter();
  const [goalText, setGoalText] = useState("");
  const [goalDate, setGoalDate] = useState("");
  const primary = ws.transcripts.find((t) => t.id === ws.profile.primaryTranscriptId) ?? ws.transcripts[0];
  const gpa = primary ? computeGpa(primary.courses, primary.policy) : null;
  const progress = primary ? computeGraduationProgress(primary.courses, primary.requirements, primary.policy) : null;
  const terms = primary ? computeTermGpas(primary.terms, primary.courses, primary.policy) : [];
  const precision = primary?.policy.precision ?? 2;

  const recent = [
    ...ws.transcripts.map((t) => ({ id: t.id, title: t.title, kind: "Transcript", href: `/app/transcripts/${t.id}`, at: t.updatedAt })),
    ...ws.resumes.map((r) => ({ id: r.id, title: r.title, kind: "Résumé", href: `/app/resumes/${r.id}`, at: r.updatedAt })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 5);

  const name = ws.profile.preferredName || firstName(ws.profile.fullName);
  const openGoals = ws.goals.filter((g) => !g.done).sort((a, b) => (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"));
  const doneGoals = ws.goals.filter((g) => g.done);

  return (
    <PageContainer>
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.015em] text-navy">
            {greeting()}
            {name ? `, ${name}` : ""}
          </h1>
          <p className="mt-1 text-[13.5px] text-slate">
            {primary ? (
              <>
                Figures below come from <Link href={`/app/transcripts/${primary.id}`} className="text-ink underline-offset-4 hover:underline">{primary.title}</Link>.
              </>
            ) : (
              "Create a transcript to see GPA and graduation progress."
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const r = createResume();
              router.push(`/app/resumes/${r.id}`);
            }}
          >
            <FilePlus2 /> New résumé
          </Button>
          <Button
            variant="dark"
            size="sm"
            onClick={() => {
              const t = createTranscript();
              router.push(`/app/transcripts/${t.id}`);
            }}
          >
            <Plus /> New transcript
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-4">
        <StatTile label="Weighted GPA" value={formatGpa(gpa?.weighted, precision)} hint={primary?.policy.scaleName} />
        <StatTile label="Unweighted GPA" value={formatGpa(gpa?.unweighted, precision)} hint={gpa ? `${gpa.includedCount} graded courses` : undefined} />
        <StatTile label="Credits earned" value={gpa ? formatCredits(gpa.creditsEarned) : "—"} hint={gpa ? `${formatCredits(gpa.creditsAttempted)} attempted` : undefined} />
        <div className="flex items-center gap-3 bg-white px-4 py-3.5">
          <div className="relative">
            <ProgressRing value={progress?.percent ?? 0} size={52} stroke={5} />
            <span className="absolute inset-0 flex items-center justify-center text-[11px] font-semibold text-navy">{progress ? `${Math.round(progress.percent * 100)}%` : "—"}</span>
          </div>
          <div>
            <p className="text-xs text-slate">Graduation progress</p>
            <p className="text-[11.5px] text-slate">
              {progress && progress.requiredTotal > 0 ? `${formatCredits(progress.appliedTotal)} of ${formatCredits(progress.requiredTotal)} required credits` : "Add requirements in the transcript"}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-8">
          <section>
            <SectionTitle action={primary ? <Link href="/app/records" className="text-xs text-brand hover:underline">Academic records</Link> : undefined}>
              Academic progress
            </SectionTitle>
            <Panel className="p-4">
              <GpaChart rows={terms} precision={precision} />
            </Panel>
          </section>

          <section>
            <SectionTitle>Recently edited</SectionTitle>
            {recent.length ? (
              <Panel className="divide-y divide-line">
                {recent.map((d) => (
                  <Link key={d.id} href={d.href} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-mist/70">
                    {d.kind === "Transcript" ? <ScrollText className="size-4 text-slate" /> : <FileText className="size-4 text-slate" />}
                    <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink">{d.title}</span>
                    <span className="hidden text-xs text-slate sm:block">{d.kind}</span>
                    <span className="w-24 text-right text-xs text-slate">{relativeTime(d.at)}</span>
                    <ArrowRight className="size-3.5 text-slate opacity-0 transition-opacity group-hover:opacity-100" />
                  </Link>
                ))}
              </Panel>
            ) : (
              <Panel className="px-4 py-8 text-center text-[13px] text-slate">Documents you edit will appear here.</Panel>
            )}
          </section>
        </div>

        <div className="space-y-8">
          <section>
            <SectionTitle>Quick create</SectionTitle>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: "Transcript", icon: ScrollText, onClick: () => router.push(`/app/transcripts/${createTranscript().id}`) },
                { label: "Résumé", icon: FileText, onClick: () => router.push(`/app/resumes/${createResume().id}`) },
                { label: "Import records", icon: Upload, onClick: () => router.push("/app/transcripts?import=1") },
                { label: "Find achievements", icon: Sparkles, onClick: () => router.push("/app/assistant") },
              ].map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={q.onClick}
                  className="flex items-center gap-2.5 rounded-lg border border-line bg-white px-3 py-2.5 text-left text-[13px] text-ink transition-all hover:-translate-y-px hover:shadow-[0_4px_12px_-6px_rgb(15_23_42/0.2)]"
                >
                  <q.icon className="size-4 text-brand" strokeWidth={1.75} />
                  {q.label}
                </button>
              ))}
            </div>
          </section>

          <section>
            <SectionTitle>Upcoming goals</SectionTitle>
            <Panel>
              <ul className="divide-y divide-line">
                {openGoals.map((g) => (
                  <li key={g.id} className="group flex items-center gap-2.5 px-3 py-2.5">
                    <button type="button" aria-label={`Mark “${g.title}” done`} onClick={() => upsertGoal({ ...g, done: true })} className="text-slate hover:text-brand">
                      <Circle className="size-4" />
                    </button>
                    <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{g.title}</span>
                    {g.dueDate ? <span className="text-xs text-slate">{new Date(g.dueDate + "T00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span> : null}
                    <IconButton label="Delete goal" size="xs" className="opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => deleteGoal(g.id)}>
                      <Trash2 />
                    </IconButton>
                  </li>
                ))}
                {doneGoals.slice(0, 3).map((g) => (
                  <li key={g.id} className="flex items-center gap-2.5 px-3 py-2.5">
                    <button type="button" aria-label={`Mark “${g.title}” not done`} onClick={() => upsertGoal({ ...g, done: false })} className="text-emerald-600">
                      <CircleCheck className="size-4" />
                    </button>
                    <span className="min-w-0 flex-1 truncate text-[13px] text-slate line-through">{g.title}</span>
                  </li>
                ))}
              </ul>
              <form
                className="flex gap-2 border-t border-line p-2.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!goalText.trim()) return;
                  upsertGoal({ id: uid(), title: goalText.trim(), dueDate: goalDate || undefined, done: false });
                  setGoalText("");
                  setGoalDate("");
                }}
              >
                <Input aria-label="New goal" placeholder="Add a goal…" value={goalText} onChange={(e) => setGoalText(e.target.value)} />
                <Input aria-label="Due date" type="date" value={goalDate} onChange={(e) => setGoalDate(e.target.value)} className="w-36" />
                <Button type="submit" size="sm" variant="secondary" aria-label="Add goal">
                  <Plus />
                </Button>
              </form>
            </Panel>
          </section>

          <section>
            <SectionTitle>Recent activity</SectionTitle>
            {ws.activity.length ? (
              <ol className="relative space-y-3 border-l border-line pl-4">
                {ws.activity.slice(0, 6).map((a) => (
                  <li key={a.id} className="relative text-[13px]">
                    <span className="absolute -left-[21px] top-1.5 size-2 rounded-full border-2 border-white bg-electric" />
                    {a.href ? (
                      <Link href={a.href} className="text-ink hover:underline">
                        {a.message}
                      </Link>
                    ) : (
                      <span className="text-ink">{a.message}</span>
                    )}
                    <p className="text-xs text-slate">{relativeTime(a.createdAt)}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-[13px] text-slate">Activity such as new documents and exports will show up here.</p>
            )}
          </section>
        </div>
      </div>
      {ws.transcripts.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-slate-300 p-6 text-center">
          <p className="text-[14px] font-medium text-ink">Your first transcript is one click away.</p>
          <ButtonLink href="/app/transcripts" variant="secondary" size="sm" className="mt-3">
            Go to transcripts
          </ButtonLink>
        </div>
      ) : null}
    </PageContainer>
  );
}
