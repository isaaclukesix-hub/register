"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, Compass, FileText, ScrollText, X } from "lucide-react";
import { useWorkspace } from "@/lib/data/workspace-context";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { RESUME_PURPOSES, SCHOOL_TYPES, type ResumePurpose, type SchoolType } from "@/types";
import { cn } from "@/lib/utils";

type Goal = "transcript" | "resume";

const CHOICES: { value: Goal; icon: typeof ScrollText; title: string; body: string }[] = [
  {
    value: "transcript",
    icon: ScrollText,
    title: "A transcript",
    body: "Courses, grades and credits by year, with GPA calculated for you. Best place to start if you have grades to record.",
  },
  {
    value: "resume",
    icon: FileText,
    title: "A résumé",
    body: "Activities, work, service and awards for college, scholarship or job applications.",
  },
];

const ease = [0.2, 0.8, 0.2, 1] as const;

/** First-run flow: choose a document, give the few details it needs, land in the editor. */
export function Onboarding() {
  const { updateProfile, createTranscript, createResume } = useWorkspace();
  const router = useRouter();
  const [step, setStep] = useState<0 | 1>(0);
  const [goal, setGoal] = useState<Goal>("transcript");
  const [name, setName] = useState("");
  const [year, setYear] = useState("");
  const [school, setSchool] = useState("");
  const [type, setType] = useState<SchoolType>("homeschool");
  const [purpose, setPurpose] = useState<ResumePurpose>("college");
  const [error, setError] = useState("");

  const choose = (g: Goal) => {
    setGoal(g);
    setError("");
    setStep(1);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Enter the student's name to continue.");
    if (year && !/^\d{4}$/.test(year)) return setError("Graduation year should be four digits, for example 2027.");
    updateProfile({ fullName: name.trim(), graduationYear: year, schoolName: school.trim(), schoolType: type });
    if (goal === "transcript") {
      const t = createTranscript({ studentName: name.trim(), graduationYear: year, schoolName: school.trim() });
      router.push(`/app/transcripts/${t.id}`);
    } else {
      const label = RESUME_PURPOSES.find((p) => p.value === purpose)?.label.split(" ")[0] ?? "";
      const r = createResume({ fullName: name.trim(), purpose, title: `${label} résumé`.trim() });
      router.push(`/app/resumes/${r.id}`);
    }
  };

  return (
    <div className="mx-auto flex min-h-full max-w-[620px] flex-col px-5 py-12 sm:py-20">
      <div className="mb-10 flex items-center gap-2 text-[12px] text-slate" aria-label={`Step ${step + 1} of 2`}>
        {[0, 1].map((i) => (
          <span key={i} className={cn("h-[3px] w-8 rounded-full transition-colors", i <= step ? "bg-navy" : "bg-line")} />
        ))}
        <span className="ml-2 tabular-nums">{step + 1} / 2</span>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {step === 0 ? (
          <motion.div key="choose" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25, ease }}>
            <h1 className="font-display text-[40px] leading-[1.04] tracking-[-0.02em] text-navy sm:text-[46px]">Where would you like to start?</h1>
            <p className="mt-3 text-[14.5px] text-slate">You can do the rest at any time. Everything draws on the same profile.</p>
            <div className="mt-9 divide-y divide-line border-y border-line">
              <Link
                href="/discover"
                className="group flex w-full items-start gap-4 py-5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              >
                <Compass className="mt-0.5 size-5 shrink-0 text-slate transition-colors group-hover:text-brand" strokeWidth={1.5} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15.5px] font-medium text-ink">Find scholarships</span>
                  <span className="mt-1 block text-[13.5px] leading-relaxed text-slate">Answer a few questions and see scholarships that fit you, with the reasons for each.</span>
                </span>
                <ArrowRight className="mt-1 size-4 shrink-0 text-slate transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
              </Link>
              {CHOICES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => choose(c.value)}
                  className="group flex w-full items-start gap-4 py-5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                >
                  <c.icon className="mt-0.5 size-5 shrink-0 text-slate transition-colors group-hover:text-brand" strokeWidth={1.5} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15.5px] font-medium text-ink">{c.title}</span>
                    <span className="mt-1 block text-[13.5px] leading-relaxed text-slate">{c.body}</span>
                  </span>
                  <ArrowRight className="mt-1 size-4 shrink-0 text-slate transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
                </button>
              ))}
            </div>
            <p className="mt-8 text-[13px] text-slate">
              Want to look around first?{" "}
              <a href="/demo" className="font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
                Open the sample workspace
              </a>{" "}
              with a fictional student. It won&apos;t mix with your own records.
            </p>
          </motion.div>
        ) : (
          <motion.form
            key="details"
            onSubmit={submit}
            noValidate
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25, ease }}
          >
            <button type="button" onClick={() => setStep(0)} className="mb-6 inline-flex items-center gap-1.5 text-[13px] text-slate hover:text-ink">
              <ArrowLeft className="size-3.5" /> Back
            </button>
            <h1 className="font-display text-[40px] leading-[1.04] tracking-[-0.02em] text-navy sm:text-[46px]">
              {goal === "transcript" ? "Who is the transcript for?" : "Who is the résumé for?"}
            </h1>
            <p className="mt-3 text-[14.5px] text-slate">Only the name is required. Everything can be changed later in the editor.</p>

            <div className="mt-9 grid gap-4 sm:grid-cols-2">
              <Field label="Student's full name" className="sm:col-span-2" error={error || undefined}>
                {(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="e.g. Jordan Lee" autoFocus />}
              </Field>
              <Field label="Graduation year" optional>
                {(id) => <Input id={id} value={year} onChange={(e) => setYear(e.target.value)} inputMode="numeric" placeholder="2027" maxLength={4} />}
              </Field>
              {goal === "transcript" ? (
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
              ) : (
                <Field label="Used for">
                  {(id) => (
                    <Select id={id} value={purpose} onChange={(e) => setPurpose(e.target.value as ResumePurpose)}>
                      {RESUME_PURPOSES.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              )}
              {goal === "transcript" ? (
                <Field label="School name" optional className="sm:col-span-2" hint="Homeschool families often use a family school name.">
                  {(id) => <Input id={id} value={school} onChange={(e) => setSchool(e.target.value)} placeholder="e.g. Lee Family Academy" />}
                </Field>
              ) : null}
            </div>

            <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-6">
              <p className="text-[12.5px] text-slate">{goal === "transcript" ? "Next: add courses year by year, or import a file." : "Next: add activities, work and awards."}</p>
              <Button type="submit" variant="dark">
                Create {goal === "transcript" ? "transcript" : "résumé"} <ArrowRight />
              </Button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}

const DISMISS_KEY = "sf.checklist.dismissed";

/** A short, dismissible checklist shown on the dashboard until the basics are done. */
export function GettingStarted() {
  const { ws, mode } = useWorkspace();
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => setDismissed(window.localStorage.getItem(DISMISS_KEY) === "1"), []);

  const t = ws.transcripts[0];
  const steps = [
    { done: ws.transcripts.length > 0, label: "Create a transcript", href: "/app/transcripts" },
    { done: ws.transcripts.some((x) => x.courses.length >= 4), label: "Add a year of courses", href: t ? `/app/transcripts/${t.id}` : "/app/transcripts" },
    { done: ws.achievements.length > 0, label: "Record an activity or award", href: "/app/activities" },
    { done: ws.resumes.length > 0, label: "Start a résumé", href: "/app/resumes" },
    { done: ws.versions.length > 0, label: "Save a version before you send anything", href: t ? `/app/transcripts/${t.id}` : "/app/transcripts" },
  ];
  const done = steps.filter((s) => s.done).length;
  if (mode === "demo" || dismissed || done === steps.length) return null;

  return (
    <section aria-labelledby="getting-started" className="mb-8 rounded-lg border border-line bg-white">
      <div className="flex items-center gap-3 border-b border-line px-4 py-2.5">
        <h2 id="getting-started" className="text-[13px] font-medium text-ink">
          Getting started
        </h2>
        <span className="text-[12px] tabular-nums text-slate">
          {done} of {steps.length}
        </span>
        <div className="h-1 w-24 overflow-hidden rounded-full bg-line" aria-hidden>
          <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${(done / steps.length) * 100}%` }} />
        </div>
        <button
          type="button"
          aria-label="Hide checklist"
          onClick={() => {
            window.localStorage.setItem(DISMISS_KEY, "1");
            setDismissed(true);
          }}
          className="ml-auto rounded p-1 text-slate hover:bg-mist hover:text-ink"
        >
          <X className="size-3.5" />
        </button>
      </div>
      <ol className="grid sm:grid-cols-5">
        {steps.map((s, i) => (
          <li key={s.label} className={cn("border-line", i > 0 && "border-t sm:border-l sm:border-t-0")}>
            <Link href={s.href} className="flex h-full items-start gap-2.5 px-4 py-3 text-[12.5px] leading-snug transition-colors hover:bg-mist/60">
              <span
                className={cn(
                  "mt-px flex size-4 shrink-0 items-center justify-center rounded-full border text-[10px]",
                  s.done ? "border-brand bg-brand text-white" : "border-slate-300 text-slate",
                )}
              >
                {s.done ? <Check className="size-2.5" strokeWidth={3} /> : i + 1}
              </span>
              <span className={s.done ? "text-slate line-through decoration-slate/40" : "text-ink"}>{s.label}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
