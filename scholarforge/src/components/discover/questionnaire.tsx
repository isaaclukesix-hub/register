"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CornerDownLeft } from "lucide-react";
import type { StudentProfile } from "@/lib/scholarships/schema";
import { STAGES, hasEnoughForResults, nextQuestion, questionsFor, stageProgress, type Question } from "@/lib/onboarding/engine";
import { StepTransition } from "@/components/motion/primitives";
import { cn } from "@/lib/utils";
import { ActivityInput, ChoiceList, CollegeStatusInput, CollegesInput, GpaInput, MajorsInput, StateInput, StoryInput, TestsInput, YearInput } from "./question-inputs";

/** Kinds that advance by themselves as soon as an option is chosen. */

export function Questionnaire({
  profile, setProfile, history, setHistory, onFinish,
}: {
  profile: StudentProfile;
  setProfile: (p: StudentProfile) => void;
  history: string[];
  setHistory: (h: string[]) => void;
  onFinish: () => void;
}) {
  const [cursor, setCursor] = useState<string | null>(null);
  const [direction, setDirection] = useState<1 | -1>(1);
  const advanceTimer = useRef<number | null>(null);

  // The current question is either one we navigated back to, or the next unanswered one.
  const all = useMemo(() => questionsFor(profile), [profile]);
  const current: Question | null = (cursor && all.find((q) => q.id === cursor)) || nextQuestion({ profile, history });
  const { stage, completedStages } = stageProgress({ profile, history }, current);
  const enough = hasEnoughForResults(profile);

  const advance = useCallback(() => {
    if (!current) return onFinish();
    setDirection(1);
    const h = history.includes(current.id) ? history : [...history, current.id];
    setHistory(h);
    // After revisiting an earlier question, continue from the first unanswered one.
    setCursor(null);
    if (!nextQuestion({ profile, history: h })) onFinish();
  }, [current, history, onFinish, profile, setHistory]);

  const back = () => {
    if (!current) return;
    const idx = history.indexOf(current.id);
    const prevId = idx > 0 ? history[idx - 1] : idx === -1 ? history.at(-1) : undefined;
    if (!prevId) return;
    setDirection(-1);
    setCursor(prevId);
  };

  const pickAndAdvance = (apply: () => void) => {
    apply();
    if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
    // A short beat so the selection registers visually before the step changes.
    advanceTimer.current = window.setTimeout(() => advance(), 180);
  };
  useEffect(() => () => { if (advanceTimer.current) window.clearTimeout(advanceTimer.current); }, []);

  // Keyboard: Enter continues; number keys pick options; Alt+← goes back.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!current) return;
      const typing = e.target instanceof HTMLTextAreaElement || (e.target instanceof HTMLInputElement && e.target.type !== "checkbox");
      if (e.key === "Enter" && !e.shiftKey && !(e.target instanceof HTMLTextAreaElement) && !(e.target instanceof HTMLButtonElement)) {
        if (current.kind === "story") return;
        e.preventDefault();
        advance();
      } else if (e.altKey && e.key === "ArrowLeft") {
        e.preventDefault();
        back();
      } else if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey && /^[1-9]$/.test(e.key)) {
        // Works for every choice-style question: press the nth option as if clicked.
        const opts = document.querySelectorAll<HTMLElement>('[data-question] [role="radio"], [data-question] [role="checkbox"]');
        const el = opts[Number(e.key) - 1];
        if (!el) return;
        e.preventDefault();
        el.click();
        el.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const stageIndex = stage === "results" ? STAGES.length : STAGES.findIndex((s) => s.id === stage);

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] flex-col">
      {/* Stage progress: meaningful groups, no misleading percentage. */}
      <nav aria-label="Progress" className="mx-auto w-full max-w-[640px] px-5 pt-4 sm:pt-8">
        <ol className="grid grid-cols-5 gap-1.5">
          {[...STAGES, { id: "results", label: "Your results" }].map((s, i) => (
            <li key={s.id} className="min-w-0">
              <div className="h-[3px] overflow-hidden rounded-full bg-navy/10">
                <div className={cn("h-full rounded-full bg-brand transition-transform duration-300 ease-out origin-left", i < stageIndex || completedStages.includes(s.id as never) ? "scale-x-100" : i === stageIndex ? "scale-x-50" : "scale-x-0")} />
              </div>
              <p className={cn("mt-2 hidden truncate text-[11.5px] sm:block", i === stageIndex ? "font-medium text-ink" : "text-slate")} aria-current={i === stageIndex ? "step" : undefined}>
                {s.label}
              </p>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-[12px] text-slate sm:hidden">{stage === "results" ? "Your results" : STAGES[stageIndex]?.label}</p>
      </nav>

      <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col px-5 pb-32 pt-10 sm:pt-16">
        {current ? (
          <StepTransition stepKey={current.id} direction={direction}>
            <section aria-labelledby="q-title" data-question>
              <h1 id="q-title" className="font-display text-[34px] leading-[1.05] tracking-[-0.02em] text-navy text-balance sm:text-[46px]">
                {current.prompt}
              </h1>
              {current.help ? <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-slate text-pretty">{current.help}</p> : null}
              <div className="mt-8">
                <QuestionBody q={current} profile={profile} setProfile={setProfile} pickAndAdvance={pickAndAdvance} advance={advance} />
              </div>
            </section>
          </StepTransition>
        ) : (
          <div className="text-center">
            <h1 className="font-display text-[40px] leading-[1.05] text-navy">That&apos;s everything we need.</h1>
            <p className="mt-3 text-slate">You can change any answer later.</p>
          </div>
        )}
      </div>

      {/* Sticky action bar: reachable with a thumb, above the on-screen keyboard. */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line/70 bg-white/85 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-[640px] items-center gap-2 px-5">
          <button type="button" onClick={back} disabled={!current || (history.indexOf(current.id) <= 0 && !(history.indexOf(current.id) === -1 && history.length))} className="inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-[14px] text-slate transition-colors hover:text-ink disabled:opacity-30">
            <ArrowLeft className="size-4" /> Back
          </button>
          {enough ? (
            <button type="button" onClick={onFinish} className="hidden h-11 rounded-xl px-3 text-[14px] text-ink underline decoration-line underline-offset-4 hover:decoration-ink sm:inline-flex sm:items-center">
              See my results now
            </button>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            {current?.optional ? (
              <button type="button" onClick={advance} className="h-11 rounded-xl px-3 text-[14px] text-slate transition-colors hover:text-ink">
                Skip
              </button>
            ) : null}
            {current && current.kind !== "story" ? (
              <button type="button" onClick={advance} disabled={current.kind === "year" && !profile.graduationYear} className="group inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-5 text-[14.5px] font-medium text-white shadow-[0_8px_20px_-10px_rgb(11_18_32/0.6)] transition-[transform,opacity] duration-100 active:scale-[0.97] disabled:opacity-40">
                Continue <CornerDownLeft className="hidden size-3.5 opacity-60 sm:block" /><ArrowRight className="size-4 sm:hidden" />
              </button>
            ) : current?.kind === "story" ? (
              <button type="button" onClick={advance} className="h-11 rounded-xl px-3 text-[14px] text-slate hover:text-ink">I&apos;ll pick from a list</button>
            ) : (
              <button type="button" onClick={onFinish} className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-5 text-[14.5px] font-medium text-white">Find my scholarships <ArrowRight className="size-4" /></button>
            )}
          </div>
        </div>
        {enough ? (
          <div className="mx-auto mt-1 max-w-[640px] px-5 sm:hidden">
            <button type="button" onClick={onFinish} className="text-[13px] text-ink underline decoration-line underline-offset-4">See my results now</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function QuestionBody({ q, profile, setProfile, pickAndAdvance, advance }: { q: Question; profile: StudentProfile; setProfile: (p: StudentProfile) => void; pickAndAdvance: (fn: () => void) => void; advance: () => void }) {
  switch (q.kind) {
    case "single": {
      const v = q.value(profile);
      return <ChoiceList options={q.options} selected={v ? [v] : []} onPick={(val) => pickAndAdvance(() => setProfile(q.apply(profile, val)))} />;
    }
    case "multi": {
      const sel = q.value(profile);
      return <ChoiceList multi options={q.options} selected={sel} onPick={(val) => setProfile(q.apply(profile, sel.includes(val) ? sel.filter((x) => x !== val) : [...sel, val]))} />;
    }
    case "year":
      return <YearInput value={profile.graduationYear} onChange={(y) => pickAndAdvance(() => setProfile({ ...profile, graduationYear: y, gradeLevel: undefined }))} />;
    case "gpa":
      return <GpaInput profile={profile} onChange={(gpa) => setProfile({ ...profile, gpa })} />;
    case "tests":
      return <TestsInput profile={profile} onChange={(tests) => setProfile({ ...profile, tests })} />;
    case "colleges":
      return <CollegesInput profile={profile} onChange={(colleges) => setProfile({ ...profile, colleges })} />;
    case "majors":
      return <MajorsInput profile={profile} onChange={(majors) => setProfile({ ...profile, majors })} />;
    case "state":
      return <StateInput value={profile.state} onChange={(state) => setProfile({ ...profile, state })} />;
    case "story":
      return (
        <StoryInput
          profile={profile}
          onConfirm={(p) => {
            setProfile(p);
            advance();
          }}
        />
      );
    case "college_status": {
      const c = profile.colleges[q.collegeIndex];
      return (
        <CollegeStatusInput
          value={c?.status}
          onPick={(status) => pickAndAdvance(() => setProfile({ ...profile, colleges: profile.colleges.map((x, i) => (i === q.collegeIndex ? { ...x, status: status as typeof x.status } : x)) }))}
        />
      );
    }
    case "activity": {
      const a = profile.activities.find((x) => x.id === q.activityId);
      if (!a) return null;
      return <ActivityInput activity={a} onChange={(next) => setProfile({ ...profile, activities: profile.activities.map((x) => (x.id === a.id ? next : x)) })} />;
    }
  }
}
