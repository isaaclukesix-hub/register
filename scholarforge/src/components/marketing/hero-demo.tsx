"use client";
/**
 * The hero's product demo: a fictional student moving through the six steps of
 * ScholarForge. Everything shown is sample data and is labelled as such. It
 * advances on its own, pauses on hover, focus or when off-screen, and with
 * reduced motion it waits for the visitor to pick a step.
 */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { Check, CircleCheck, CircleHelp, ExternalLink, GraduationCap, Loader2, Sparkles } from "lucide-react";
import { duration, ease, travel } from "@/lib/motion/tokens";
import { cn } from "@/lib/utils";

const STEPS = [
  { id: "profile", label: "Profile" },
  { id: "colleges", label: "Universities" },
  { id: "activities", label: "Activities" },
  { id: "discover", label: "Discovering" },
  { id: "why", label: "Why it matches" },
  { id: "organize", label: "Organize" },
] as const;
type StepId = (typeof STEPS)[number]["id"];
const STEP_MS = 3600;

export function HeroDemo() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const visible = useInView(ref, { amount: 0.35 });

  useEffect(() => {
    if (reduce || paused || !visible) return;
    const t = window.setTimeout(() => setI((x) => (x + 1) % STEPS.length), STEP_MS);
    return () => window.clearTimeout(t);
  }, [i, reduce, paused, visible]);

  const step = STEPS[i].id;
  return (
    <div
      ref={ref}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04),0_24px_60px_-24px_rgb(15_23_42/0.25)]"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line bg-mist/60 px-4 py-2.5">
        <div className="flex items-center gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-slate-300" /><span className="size-2.5 rounded-full bg-slate-300" /><span className="size-2.5 rounded-full bg-slate-300" />
        </div>
        <p className="truncate text-[11.5px] text-slate">Sample: a fictional student, fictional scholarships</p>
      </div>
      <div className="grid md:grid-cols-[13rem_1fr]">
        <div role="tablist" aria-label="Demo steps" className="flex gap-1 overflow-x-auto border-b border-line p-2 md:flex-col md:border-b-0 md:border-r md:p-3">
          {STEPS.map((s, n) => (
            <button
              key={s.id}
              role="tab"
              aria-selected={n === i}
              aria-controls="hero-demo-panel"
              onClick={() => setI(n)}
              className={cn(
                "relative flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[12.5px] transition-colors duration-150",
                n === i ? "text-navy" : "text-slate hover:text-ink",
              )}
            >
              {n === i ? <motion.span layoutId="hero-demo-pill" className="absolute inset-0 -z-0 rounded-lg bg-mist" transition={{ type: "spring", bounce: 0.12, duration: 0.4 }} /> : null}
              <span className={cn("relative flex size-5 items-center justify-center rounded-full border text-[10.5px] tabular-nums", n < i ? "border-brand bg-brand text-white" : n === i ? "border-brand text-brand" : "border-line")}>
                {n < i ? <Check className="size-3" strokeWidth={3} /> : n + 1}
              </span>
              <span className="relative">{s.label}</span>
              {n === i && !reduce && !paused ? (
                <motion.span key={`bar-${i}`} aria-hidden className="absolute bottom-1 left-3 right-3 hidden h-px origin-left bg-brand/40 md:block" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: STEP_MS / 1000, ease: "linear" }} />
              ) : null}
            </button>
          ))}
        </div>
        <div id="hero-demo-panel" role="tabpanel" aria-live="polite" className="relative min-h-[360px] bg-[linear-gradient(180deg,#fbfcfe,#f4f7fc)] p-5 sm:p-8">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              initial={{ opacity: 0, y: travel.md }}
              animate={{ opacity: 1, y: 0, transition: { duration: duration.question, ease: ease.out } }}
              exit={{ opacity: 0, y: -travel.sm, transition: { duration: duration.standard * 0.7, ease: ease.in } }}
              className="mx-auto max-w-[520px]"
            >
              <Scene id={step} />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-line bg-white p-4 shadow-[0_1px_2px_rgb(15_23_42/0.04)]", className)}>{children}</div>;
}
function Q({ children }: { children: React.ReactNode }) {
  return <p className="mb-4 font-display text-[24px] leading-tight tracking-[-0.01em] text-navy sm:text-[28px]">{children}</p>;
}
function Appear({ children, delay, as = "div", className }: { children: React.ReactNode; delay: number; as?: "div" | "li"; className?: string }) {
  // Rendered as the list item itself inside lists, so list semantics stay valid for assistive tech.
  const Tag = as === "li" ? motion.li : motion.div;
  return (
    <Tag className={className} initial={{ opacity: 0, y: travel.sm }} animate={{ opacity: 1, y: 0 }} transition={{ duration: duration.standard, delay, ease: ease.out }}>
      {children}
    </Tag>
  );
}

function Scene({ id }: { id: StepId }) {
  switch (id) {
    case "profile":
      return (
        <>
          <Q>When do you graduate?</Q>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {["2027", "2028", "2029", "2030"].map((y, n) => (
              <Appear key={y} delay={0.05 * n}>
                <div className={cn("rounded-lg border px-3 py-2.5 text-center text-[14px] tabular-nums", y === "2027" ? "border-brand bg-brand/5 font-medium text-navy" : "border-line bg-white text-ink/70")}>{y}</div>
              </Appear>
            ))}
          </div>
          <Appear delay={0.35}>
            <Card className="mt-4 flex items-center gap-3">
              <GraduationCap className="size-4 text-brand" />
              <span className="text-[13px] text-ink">Homeschool, with a co-op · GPA 3.7 unweighted</span>
            </Card>
          </Appear>
        </>
      );
    case "colleges":
      return (
        <>
          <Q>Which colleges are you considering?</Q>
          <div className="flex flex-wrap gap-2">
            {[["Ohio State University", "Applying"], ["Purdue University", "Considering"], ["Miami University", "Considering"]].map(([n, s], k) => (
              <Appear key={n} delay={0.12 * k}>
                <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-[13px] text-ink">
                  {n}<span className="rounded-full bg-mist px-2 py-0.5 text-[11px] text-slate">{s}</span>
                </span>
              </Appear>
            ))}
          </div>
          <Appear delay={0.45}>
            <p className="mt-4 text-[12.5px] text-slate">Some scholarships are offered by a university itself, so this helps us look in the right places.</p>
          </Appear>
        </>
      );
    case "activities":
      return (
        <>
          <Q>Tell us what you do outside class.</Q>
          <Card className="text-[13.5px] leading-relaxed text-ink/80">
            <Typed text="I started a finance club at my co-op and I tutor middle schoolers in math on weekends." />
          </Card>
          <p className="mb-2 mt-4 flex items-center gap-1.5 text-[12px] text-slate"><Sparkles className="size-3.5 text-brand" /> We found these. Confirm what’s right:</p>
          <div className="space-y-2">
            {[["Finance club", "Founder · Entrepreneurship"], ["Math tutoring", "Volunteer · Community service"]].map(([a, b], k) => (
              <Appear key={a} delay={1.4 + k * 0.15}>
                <Card className="flex items-center gap-3 py-2.5">
                  <span className="flex size-4 items-center justify-center rounded border border-brand bg-brand text-white"><Check className="size-3" strokeWidth={3} /></span>
                  <span className="text-[13px] font-medium text-ink">{a}</span>
                  <span className="text-[12px] text-slate">{b}</span>
                </Card>
              </Appear>
            ))}
          </div>
        </>
      );
    case "discover":
      return (
        <>
          <Q>Finding scholarships for you</Q>
          <ul className="space-y-2.5">
            {["Reading your profile", "Checking scholarship sources", "Removing expired listings", "Checking eligibility", "Ranking by fit"].map((s, k) => (
              <motion.li
                key={s}
                className="flex items-center gap-3 text-[13.5px] text-ink"
                initial={{ opacity: 0, y: travel.sm }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: duration.standard, delay: k * 0.35, ease: ease.out }}
              >
                <StageIcon doneAfter={k * 0.35 + 0.5} />
                {s}
              </motion.li>
            ))}
          </ul>
          <p className="mt-5 text-[12px] text-slate">The real search shows only the steps it is actually doing.</p>
        </>
      );
    case "why":
      return (
        <>
          <Card>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[14.5px] font-medium text-navy">Young Founders Award</p>
                <p className="text-[12px] text-slate">Fictional example · $2,500 · Due Mar 1</p>
              </div>
              <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-medium text-brand-700">Strong fit</span>
            </div>
            <p className="mt-4 text-[12px] font-medium text-ink">Why it matches</p>
            <ul className="mt-1.5 space-y-1 text-[12.5px] text-ink/75">
              <Appear as="li" delay={0.1}>You founded a finance club → entrepreneurship, leadership</Appear>
              <Appear as="li" delay={0.25}>Tutoring → community education</Appear>
            </ul>
            <p className="mt-4 text-[12px] font-medium text-ink">Eligibility</p>
            <ul className="mt-1.5 space-y-1 text-[12.5px]">
              <Appear as="li" delay={0.4} className="flex items-center gap-2 text-ink/75"><CircleCheck className="size-3.5 text-emerald-600" /> Class of 2027</Appear>
              <Appear as="li" delay={0.5} className="flex items-center gap-2 text-ink/75"><CircleCheck className="size-3.5 text-emerald-600" /> GPA 3.0 or higher</Appear>
              <Appear as="li" delay={0.6} className="flex items-center gap-2 text-ink/75"><CircleHelp className="size-3.5 text-amber-600" /> Ohio residency: confirm on the official page</Appear>
            </ul>
          </Card>
          <p className="mt-3 text-[12px] text-slate">Fit describes how well it matches you, not your odds of winning.</p>
        </>
      );
    case "organize":
      return (
        <>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[14.5px] font-medium text-navy">Young Founders Award</p>
            <span className="inline-flex items-center gap-1 text-[12px] text-brand"><ExternalLink className="size-3" /> Official page</span>
          </div>
          <Card className="p-0">
            <p className="border-b border-line px-4 py-2 text-[11.5px] font-medium text-slate">Required by the scholarship</p>
            {[["Essay: a problem you solved (500 words)", true], ["One recommendation letter", false], ["Transcript", false]].map(([l, d], k) => (
              <ChecklistRow key={String(l)} label={String(l)} done={Boolean(d)} delay={0.15 * k} />
            ))}
            <p className="border-y border-line px-4 py-2 text-[11.5px] font-medium text-slate">Suggested preparation</p>
            <ChecklistRow label="Ask your recommender four weeks ahead" done delay={0.5} muted />
          </Card>
        </>
      );
  }
}

function ChecklistRow({ label, done, delay, muted }: { label: string; done: boolean; delay: number; muted?: boolean }) {
  return (
    <Appear delay={delay}>
      <div className="flex items-center gap-3 px-4 py-2.5">
        <span className={cn("flex size-4 items-center justify-center rounded border", done ? "border-brand bg-brand text-white" : "border-slate-300")}>{done ? <Check className="size-3" strokeWidth={3} /> : null}</span>
        <span className={cn("text-[13px]", done ? "text-slate line-through" : muted ? "text-slate" : "text-ink")}>{label}</span>
      </div>
    </Appear>
  );
}

function StageIcon({ doneAfter }: { doneAfter: number }) {
  const [done, setDone] = useState(false);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return setDone(true);
    const t = window.setTimeout(() => setDone(true), doneAfter * 1000);
    return () => window.clearTimeout(t);
  }, [doneAfter, reduce]);
  return done ? <CircleCheck className="size-4 text-emerald-600" /> : <Loader2 className="size-4 animate-spin text-brand" />;
}

function Typed({ text }: { text: string }) {
  const reduce = useReducedMotion();
  const [n, setN] = useState(reduce ? text.length : 0);
  useEffect(() => {
    if (reduce) return setN(text.length);
    const t = window.setInterval(() => setN((x) => (x >= text.length ? x : x + 2)), 22);
    return () => window.clearInterval(t);
  }, [text, reduce]);
  return (
    <>
      <span aria-hidden>{text.slice(0, n)}</span>
      <span className="sr-only">{text}</span>
      {n < text.length ? <span aria-hidden className="ml-px inline-block h-4 w-px translate-y-0.5 animate-pulse bg-ink" /> : null}
    </>
  );
}
