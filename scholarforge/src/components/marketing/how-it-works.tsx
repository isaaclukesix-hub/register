"use client";
import { motion } from "motion/react";
import { FileDown, PenLine, UserRound } from "lucide-react";
import { Eyebrow, Reveal } from "./reveal";

const STEPS = [
  {
    icon: UserRound,
    title: "Build your academic profile.",
    body: "Add courses year by year, import an existing transcript or spreadsheet, and record activities, work and awards once.",
  },
  {
    icon: PenLine,
    title: "Create and personalize your documents.",
    body: "Choose a template, set your grading policy, reorder sections and tailor résumé versions for each application.",
  },
  {
    icon: FileDown,
    title: "Export and prepare for what's next.",
    body: "Download print-ready PDFs with descriptive filenames, and keep versions so you can always go back.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-24 border-y border-line bg-mist/60 py-24 sm:py-32">
      <div className="mx-auto max-w-[1120px] px-6">
        <Reveal className="max-w-2xl">
          <Eyebrow>How it works</Eyebrow>
          <h2 className="mt-5 font-display text-[40px] leading-[1.04] tracking-[-0.02em] text-navy sm:text-[56px]">Three steps from records to ready.</h2>
        </Reveal>

        <div className="relative mt-16">
          {/* connecting line */}
          <svg className="absolute left-0 top-[27px] hidden h-2 w-full md:block" preserveAspectRatio="none" viewBox="0 0 100 2" aria-hidden>
            <line x1="5" y1="1" x2="95" y2="1" stroke="#E2E8F0" strokeWidth="0.4" vectorEffect="non-scaling-stroke" />
            <motion.line
              x1="5"
              y1="1"
              x2="95"
              y2="1"
              stroke="url(#hiw)"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
              initial={{ pathLength: 0 }}
              whileInView={{ pathLength: 1 }}
              viewport={{ once: true, margin: "-120px" }}
              transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1] }}
            />
            <defs>
              <linearGradient id="hiw" x1="0" x2="1">
                <stop offset="0" stopColor="#60A5FA" />
                <stop offset="1" stopColor="#2563EB" />
              </linearGradient>
            </defs>
          </svg>
          <ol className="grid gap-12 md:grid-cols-3 md:gap-10">
            {STEPS.map((s, i) => (
              <Reveal key={s.title} delay={0.15 + i * 0.2}>
                <li className="relative">
                  <div className="flex items-center gap-4">
                    <span className="relative z-10 flex size-14 items-center justify-center rounded-2xl border border-line bg-white text-brand shadow-[0_1px_2px_rgb(15_23_42/0.06),0_8px_20px_-10px_rgb(37_99_235/0.4)]">
                      <s.icon className="size-5" strokeWidth={1.75} />
                    </span>
                    <span className="font-mono text-xs text-slate">Step {i + 1}</span>
                  </div>
                  <h3 className="mt-6 text-[22px] leading-snug tracking-tight text-navy">{s.title}</h3>
                  <p className="mt-2.5 text-[15px] leading-relaxed text-ink/60">{s.body}</p>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
