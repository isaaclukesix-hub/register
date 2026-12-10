"use client";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BarChart3, Check, FileText, RefreshCw, ScrollText, Sparkles, X } from "lucide-react";
import type { Course, CourseLevel, Resume, TemplateId } from "@/types";
import { sampleResume, sampleTranscript } from "@/lib/data/sample";
import { computeGpa, computeGraduationProgress, computeSubjectGpas, computeTermGpas, formatCredits, formatGpa, LEVEL_NAMES } from "@/lib/gpa/engine";
import { TEMPLATES } from "@/lib/documents/templates";
import { Paper } from "@/components/documents/paper";
import { TranscriptDocument } from "@/components/documents/transcript-document";
import { ResumeDocument } from "@/components/documents/resume-document";
import { cn } from "@/lib/utils";
import { Eyebrow, Reveal } from "./reveal";
import { ProgressRing } from "./widgets";

type Tab = "transcript" | "resume" | "assistant" | "dashboard";
const TABS: { id: Tab; label: string; icon: typeof FileText }[] = [
  { id: "transcript", label: "Transcript", icon: ScrollText },
  { id: "resume", label: "Résumé", icon: FileText },
  { id: "assistant", label: "Assistant", icon: Sparkles },
  { id: "dashboard", label: "Dashboard", icon: BarChart3 },
];

export function ProductDemo() {
  const [tab, setTab] = useState<Tab>("transcript");
  return (
    <section id="documents" className="relative scroll-mt-24 py-24 sm:py-32">
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,#fff,#f5f8fd_30%,#f5f8fd_70%,#fff)]" />
      <div className="mx-auto max-w-[1120px] px-6">
        <Reveal className="mx-auto max-w-2xl text-center">
          <Eyebrow>When it’s time to apply</Eyebrow>
          <h2 className="mt-5 font-display text-[40px] leading-[1.04] tracking-[-0.02em] text-navy sm:text-[56px]">
            Your transcript and résumé, ready for every application.
          </h2>
          <p className="mt-4 text-[16.5px] text-ink/60">
            Many scholarships ask for a transcript and a résumé. Build both once and reuse them. Try it here: this runs the same
            engine as the app, with a fictional student and nothing saved.{" "}
            <a href="/demo" className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
              Or open the full sample workspace.
            </a>
          </p>
        </Reveal>

        <div role="tablist" aria-label="Product demonstration" className="mx-auto mt-12 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1 shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              id={`demo-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`demo-panel-${t.id}`}
              onClick={() => setTab(t.id)}
              className={cn(
                "relative inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-[13px] sm:px-3.5 font-medium transition-colors",
                tab === t.id ? "text-white" : "text-ink/65 hover:text-ink",
              )}
            >
              {tab === t.id ? (
                <motion.span layoutId="demo-pill" className="absolute inset-0 rounded-lg bg-navy" transition={{ type: "spring", bounce: 0.15, duration: 0.45 }} />
              ) : null}
              <t.icon className="relative hidden size-4 sm:block" />
              <span className="relative">{t.label}</span>
            </button>
          ))}
        </div>

        <div className="mt-8 overflow-hidden rounded-2xl border border-line bg-white shadow-float">
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              id={`demo-panel-${tab}`}
              role="tabpanel"
              aria-labelledby={`demo-tab-${tab}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            >
              {tab === "transcript" ? <TranscriptDemo /> : tab === "resume" ? <ResumeDemo /> : tab === "assistant" ? <AssistantDemo /> : <DashboardDemo />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const GRADES = ["A", "A-", "B+", "B", "B-", "C+", "C", "D", "F"];
const LEVELS: CourseLevel[] = ["standard", "honors", "ap", "dual_enrollment"];

function TranscriptDemo() {
  const base = useMemo(() => sampleTranscript(), []);
  const [courses, setCourses] = useState<Course[]>(base.courses);
  const transcript = { ...base, courses };
  const g11 = base.terms[2];
  const gpa = computeGpa(courses, base.policy);
  const editable = courses.filter((c) => c.termId === g11.id);
  const set = (id: string, patch: Partial<Course>) => setCourses((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  return (
    <div className="grid lg:grid-cols-[1fr_1fr]">
      <div className="border-b border-line p-5 sm:p-7 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[13px] font-medium text-ink">Eleventh grade · {g11.schoolYear}</p>
            <p className="text-xs text-slate">Edit grades and course levels. Everything recalculates instantly.</p>
          </div>
        </div>
        <div className="mt-4 overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[360px] text-[13px]">
            <thead className="bg-mist text-left text-[11px] uppercase tracking-wider text-slate">
              <tr>
                <th className="px-3 py-2 font-medium">Course</th>
                <th className="px-2 py-2 font-medium">Level</th>
                <th className="px-2 py-2 font-medium">Grade</th>
                <th className="px-3 py-2 text-right font-medium">Cr.</th>
              </tr>
            </thead>
            <tbody>
              {editable.map((c) => (
                <tr key={c.id} className="border-t border-line">
                  <td className="px-3 py-1.5 text-ink/85">{c.name}</td>
                  <td className="px-2 py-1.5">
                    <select
                      aria-label={`Level for ${c.name}`}
                      value={c.level}
                      onChange={(e) => set(c.id, { level: e.target.value as CourseLevel })}
                      className="h-7 rounded-md border border-line bg-white px-1.5 text-xs"
                    >
                      {LEVELS.map((l) => (
                        <option key={l} value={l}>
                          {LEVEL_NAMES[l]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-1.5">
                    <select
                      aria-label={`Grade for ${c.name}`}
                      value={c.grade}
                      onChange={(e) => set(c.id, { grade: e.target.value })}
                      className="h-7 w-16 rounded-md border border-line bg-white px-1.5 text-xs font-medium"
                    >
                      {GRADES.map((g) => (
                        <option key={g}>{g}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums text-slate">{formatCredits(c.creditsAttempted)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-5 grid grid-cols-3 divide-x divide-line rounded-lg border border-line">
          {[
            ["Weighted", formatGpa(gpa.weighted)],
            ["Unweighted", formatGpa(gpa.unweighted)],
            ["Credits", formatCredits(gpa.creditsEarned)],
          ].map(([k, v]) => (
            <div key={k} className="px-4 py-3">
              <p className="text-[11px] uppercase tracking-wider text-slate">{k}</p>
              <motion.p key={v} initial={{ opacity: 0.4, y: 3 }} animate={{ opacity: 1, y: 0 }} className="mt-0.5 font-display text-3xl text-navy tabular-nums">
                {v}
              </motion.p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate">4.0 plus/minus scale. Honors +0.5, AP and dual enrollment +1.0. Every rule is configurable in the app.</p>
      </div>
      <div className="max-h-[560px] overflow-hidden bg-[linear-gradient(180deg,#f3f7fd,#eef3fa)] p-5 sm:p-7">
        <Paper margin={0.55} firstPageOnly>
          <TranscriptDocument transcript={transcript} />
        </Paper>
      </div>
    </div>
  );
}

function ResumeDemo() {
  const [resume, setResume] = useState<Resume>(() => sampleResume());
  const setTpl = (id: TemplateId) => {
    const t = TEMPLATES.find((x) => x.id === id)!;
    setResume((r) => ({ ...r, appearance: { ...r.appearance, templateId: id, accent: t.defaultAccent, fontFamily: t.bodyFont === "inter" ? "sans" : "serif" } }));
  };
  const summary = resume.sections.find((s) => s.type === "summary");
  const setSummary = (text: string) => setResume((r) => ({ ...r, sections: r.sections.map((s) => (s.type === "summary" ? { ...s, text } : s)) }));
  return (
    <div className="grid lg:grid-cols-[1fr_1fr]">
      <div className="space-y-5 border-b border-line p-5 sm:p-7 lg:border-b-0 lg:border-r">
        <div>
          <label htmlFor="demo-name" className="text-xs font-medium text-ink/80">
            Full name
          </label>
          <input
            id="demo-name"
            value={resume.contact.fullName}
            onChange={(e) => setResume((r) => ({ ...r, contact: { ...r.contact, fullName: e.target.value } }))}
            className="mt-1.5 h-9 w-full rounded-md border border-line px-3 text-sm focus:border-brand focus:outline-none focus:ring-3 focus:ring-brand/15"
          />
        </div>
        <div>
          <label htmlFor="demo-summary" className="text-xs font-medium text-ink/80">
            Professional summary
          </label>
          <textarea
            id="demo-summary"
            value={summary?.text ?? ""}
            onChange={(e) => setSummary(e.target.value)}
            rows={4}
            className="mt-1.5 w-full rounded-md border border-line px-3 py-2 text-sm leading-relaxed focus:border-brand focus:outline-none focus:ring-3 focus:ring-brand/15"
          />
        </div>
        <div>
          <p className="text-xs font-medium text-ink/80">Template</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTpl(t.id)}
                aria-pressed={resume.appearance.templateId === t.id}
                className={cn(
                  "rounded-lg border px-3 py-2 text-left text-[13px] transition-colors",
                  resume.appearance.templateId === t.id ? "border-brand bg-ice/60 text-navy" : "border-line text-ink/75 hover:border-slate-300",
                )}
              >
                {t.name}
                {t.atsFriendly ? <span className="mt-0.5 block text-[10.5px] text-slate">ATS-friendly</span> : null}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="max-h-[560px] overflow-hidden bg-[linear-gradient(180deg,#f3f7fd,#eef3fa)] p-5 sm:p-7">
        <Paper margin={0.55} firstPageOnly>
          <ResumeDocument resume={resume} />
        </Paper>
      </div>
    </div>
  );
}

const ASSIST_SAMPLES = [
  {
    original: "I helped at the library reading program sometimes",
    options: [
      "Tutored elementary students in reading fluency at the Eastside Public Library literacy program",
      "Supported young readers twice a month as a volunteer tutor in a public library literacy program",
    ],
  },
  {
    original: "Worked as a cashier, did inventory and stuff",
    options: [
      "Processed customer transactions and completed opening-shift inventory counts at a neighborhood grocery",
      "Handled point-of-sale transactions and assisted with inventory tracking during opening shifts",
    ],
  },
];

function AssistantDemo() {
  const [i, setI] = useState(0);
  const [opt, setOpt] = useState(0);
  const [status, setStatus] = useState<"pending" | "accepted" | "rejected">("pending");
  const sample = ASSIST_SAMPLES[i];
  const text = status === "accepted" ? sample.options[opt] : sample.original;
  const questions = [
    "Have you trained or mentored other students?",
    "Have you organized an event or led a team?",
    "Have you completed an independent project?",
    "Have you received any academic recognition?",
  ];
  return (
    <div className="grid lg:grid-cols-[1.15fr_1fr]">
      <div className="border-b border-line p-5 sm:p-7 lg:border-b-0 lg:border-r">
        <div className="flex flex-wrap gap-2">
          {ASSIST_SAMPLES.map((s, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setI(idx);
                setOpt(0);
                setStatus("pending");
              }}
              className={cn("rounded-md border px-2.5 py-1 text-xs", idx === i ? "border-brand bg-ice/60 text-navy" : "border-line text-slate hover:text-ink")}
            >
              Example {idx + 1}
            </button>
          ))}
        </div>
        <p className="mt-5 text-[11px] font-medium uppercase tracking-wider text-slate">Résumé bullet</p>
        <p className="mt-2 rounded-lg border border-line bg-mist/50 px-3 py-2.5 text-[14px] text-ink">{text}</p>

        <AnimatePresence mode="wait">
          {status === "pending" ? (
            <motion.div key={`s-${i}-${opt}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4 rounded-lg border border-brand/25 bg-ice/40 p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-medium text-brand-700">
                <Sparkles className="size-3.5" /> Suggested rewrite
              </p>
              <p className="mt-2 text-[14px] leading-relaxed text-navy">{sample.options[opt]}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => setStatus("accepted")} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-navy px-3 text-xs font-medium text-white">
                  <Check className="size-3.5" /> Accept
                </button>
                <button type="button" onClick={() => setStatus("rejected")} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-white px-3 text-xs">
                  <X className="size-3.5" /> Reject
                </button>
                <button type="button" onClick={() => setOpt((o) => (o + 1) % sample.options.length)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-white px-3 text-xs">
                  <RefreshCw className="size-3.5" /> Regenerate
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-4 flex items-center justify-between rounded-lg border border-line px-3.5 py-3 text-[13px]">
              <span className={status === "accepted" ? "text-emerald-700" : "text-slate"}>
                {status === "accepted" ? "Suggestion accepted." : "Suggestion rejected. Your original text is unchanged."}
              </span>
              <button type="button" className="text-xs font-medium text-brand" onClick={() => setStatus("pending")}>
                Undo
              </button>
            </motion.div>
          )}
        </AnimatePresence>
        <p className="mt-4 text-xs leading-relaxed text-slate">
          This demonstration uses prewritten examples. In the app, the assistant rewrites only the details you provide and never adds
          awards, titles, numbers or experience you did not enter.
        </p>
      </div>
      <div className="p-5 sm:p-7">
        <p className="text-[13px] font-medium text-ink">Achievement discovery</p>
        <p className="mt-1 text-xs text-slate">Questions that surface what students forget to mention.</p>
        <ul className="mt-4 space-y-2">
          {questions.map((q, idx) => (
            <motion.li
              key={q}
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: idx * 0.06 }}
              className="flex items-start gap-3 rounded-lg border border-line px-3.5 py-3 text-[13.5px] text-ink/85"
            >
              <span className="mt-0.5 font-mono text-[11px] text-brand">Q{idx + 1}</span>
              {q}
            </motion.li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function DashboardDemo() {
  const t = useMemo(() => sampleTranscript(), []);
  const overall = computeGpa(t.courses, t.policy);
  const terms = computeTermGpas(t.terms, t.courses, t.policy).filter((r) => r.includedCount > 0);
  const progress = computeGraduationProgress(t.courses, t.requirements, t.policy);
  const subjects = computeSubjectGpas(t.courses, t.policy).filter((s) => s.unweighted !== null).slice(0, 5);
  return (
    <div className="grid gap-px bg-line lg:grid-cols-[1.3fr_1fr]">
      <div className="bg-white p-5 sm:p-7">
        <p className="text-[13px] text-slate">Good afternoon, Avery</p>
        <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4">
          {[
            ["Weighted GPA", formatGpa(overall.weighted)],
            ["Unweighted GPA", formatGpa(overall.unweighted)],
            ["Credits earned", formatCredits(overall.creditsEarned)],
            ["Graduation", `${Math.round(progress.percent * 100)}%`],
          ].map(([k, v]) => (
            <div key={k} className="bg-white px-4 py-3">
              <p className="text-[11px] text-slate">{k}</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-navy tabular-nums">{v}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 text-xs font-medium text-ink">GPA by year</p>
        <div className="mt-3 flex h-40 items-end gap-4 border-b border-line pb-2" role="img" aria-label="Weighted and unweighted GPA by school year">
          {terms.map((r) => (
            <div key={r.term.id} className="flex flex-1 flex-col items-center gap-2">
              <div className="flex h-32 w-full items-end justify-center gap-1">
                <motion.div initial={{ height: 0 }} animate={{ height: `${((r.unweighted ?? 0) / 5) * 100}%` }} transition={{ duration: 0.7 }} className="w-1/3 rounded-t-[3px] bg-electric/60" />
                <motion.div initial={{ height: 0 }} animate={{ height: `${((r.weighted ?? 0) / 5) * 100}%` }} transition={{ duration: 0.7, delay: 0.05 }} className="w-1/3 rounded-t-[3px] bg-brand" />
              </div>
              <span className="text-[11px] text-slate">{r.term.label}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex gap-4 text-[11px] text-slate">
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-electric/60" /> Unweighted</span>
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-brand" /> Weighted</span>
        </div>
      </div>
      <div className="bg-white p-5 sm:p-7">
        <div className="flex items-center gap-4">
          <div className="relative">
            <ProgressRing value={progress.percent} size={76} stroke={7} />
            <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-navy">{Math.round(progress.percent * 100)}%</span>
          </div>
          <div>
            <p className="text-[13px] font-medium text-ink">Core requirements</p>
            <p className="text-xs text-slate">
              {formatCredits(progress.appliedTotal)} of {formatCredits(progress.requiredTotal)} credits applied
            </p>
          </div>
        </div>
        <p className="mt-6 text-xs font-medium text-ink">Subject GPA (unweighted)</p>
        <ul className="mt-3 space-y-2.5">
          {subjects.map((s) => (
            <li key={String(s.subject)} className="flex items-center gap-3 text-xs">
              <span className="w-28 truncate text-slate">{s.subject}</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ice">
                <motion.div initial={{ width: 0 }} animate={{ width: `${((s.unweighted ?? 0) / 4) * 100}%` }} transition={{ duration: 0.7 }} className="h-full rounded-full bg-brand" />
              </div>
              <span className="w-9 text-right font-medium tabular-nums text-navy">{formatGpa(s.unweighted)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
