"use client";
import { useRef } from "react";
import { motion, useScroll, useTransform, type Variants } from "motion/react";
import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Paper } from "@/components/documents/paper";
import { TranscriptDocument } from "@/components/documents/transcript-document";
import { ResumeDocument } from "@/components/documents/resume-document";
import { sampleResume, sampleTranscript } from "@/lib/data/sample";
import { AppWindow, AssistantCard, GpaCard, ProgressCard } from "./widgets";

const transcript = sampleTranscript();
const resume = sampleResume();

const words = ["Your", "future", "starts", "on", "paper."];
const ease = [0.16, 1, 0.3, 1] as const;

const container: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.1 } } };
const word: Variants = {
  hidden: { opacity: 0, y: 28, filter: "blur(8px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.9, ease } },
};
const fade = (delay: number): Variants => ({
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.8, delay, ease } },
});

export function Hero() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const tilt = useTransform(scrollYProgress, [0, 0.6], [14, 0]);
  const lift = useTransform(scrollYProgress, [0, 1], [0, -80]);
  const leftY = useTransform(scrollYProgress, [0, 1], [0, -160]);
  const rightY = useTransform(scrollYProgress, [0, 1], [0, -220]);
  const lowY = useTransform(scrollYProgress, [0, 1], [0, -120]);

  return (
    <section ref={ref} className="relative overflow-hidden">
      <div className="atmosphere absolute inset-0 -z-20" />
      <div className="hairline-grid absolute inset-x-0 top-0 -z-10 h-[900px] opacity-60" />
      <div className="grain -z-10" />

      <div className="mx-auto max-w-[1180px] px-5 pb-10 pt-36 sm:pt-44">
        <motion.div initial="hidden" animate="show" className="mx-auto flex max-w-4xl flex-col items-center text-center">
          <motion.p
            variants={fade(0)}
            className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/70 bg-white/55 px-3 py-1 text-[12.5px] text-ink/75 shadow-[0_1px_0_rgb(255_255_255/0.8)_inset] backdrop-blur"
          >
            <span className="size-1.5 rounded-full bg-brand" />
            Transcripts and résumés for every kind of high school
          </motion.p>

          <motion.h1
            variants={container}
            className="font-display text-[52px] leading-[0.98] tracking-[-0.025em] text-navy sm:text-[76px] lg:text-[100px]"
          >
            {words.map((w, i) => (
              <motion.span key={i} variants={word} className="inline-block pr-[0.22em] last:pr-0">
                {w === "paper." ? <em className="not-italic text-brand-700">{w}</em> : w}
              </motion.span>
            ))}
          </motion.h1>

          <motion.p variants={fade(0.45)} className="mt-7 max-w-xl text-[17px] leading-relaxed text-ink/65 sm:text-lg text-pretty">
            Build professional high school transcripts and résumés that capture everything you&apos;ve accomplished and prepare
            you for what&apos;s next.
          </motion.p>

          <motion.div variants={fade(0.6)} className="mt-9 flex flex-col items-center gap-3 sm:flex-row">
            <ButtonLink href="/sign-up" size="lg" variant="dark" className="group w-56 sm:w-auto">
              Get Started Free
              <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
            </ButtonLink>
            <ButtonLink href="/templates" size="lg" variant="secondary" className="w-56 sm:w-auto">
              Explore Templates
            </ButtonLink>
          </motion.div>
        </motion.div>

        {/* Cinematic product composition */}
        <div className="relative mx-auto mt-16 max-w-[1080px] sm:mt-20" style={{ perspective: 1800 }}>
          <motion.div
            initial={{ opacity: 0, y: 60 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1.1, delay: 0.55, ease }}
            style={{ rotateX: tilt, y: lift, transformOrigin: "50% 0%" }}
            className="relative mx-auto w-full max-w-[860px]"
          >
            <AppWindow title="Transcript · Avery Morgan · Class of 2027">
              <div className="grid grid-cols-1 sm:grid-cols-[220px_1fr]">
                <aside className="hidden border-r border-line/70 bg-mist/60 p-4 sm:block" aria-hidden>
                  <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-slate">Eleventh grade</p>
                  <div className="mt-3 space-y-1.5">
                    {transcript.courses
                      .filter((c) => c.termId === transcript.terms[2].id)
                      .map((c) => (
                        <div key={c.id} className="flex items-center justify-between rounded-md bg-white px-2 py-1.5 text-[11px] shadow-hairline">
                          <span className="truncate pr-2 text-ink/80">{c.name}</span>
                          <span className="font-medium text-navy">{c.grade}</span>
                        </div>
                      ))}
                  </div>
                  <p className="mt-5 text-[10px] font-medium uppercase tracking-[0.14em] text-slate">Template</p>
                  <div className="mt-2 rounded-md bg-white px-2 py-1.5 text-[11px] text-ink shadow-hairline">Academic Classic</div>
                </aside>
                <div className="bg-[linear-gradient(180deg,#f3f7fd,#eef3fa)] p-4 sm:p-7">
                  <div className="mx-auto max-w-[540px]">
                    <Paper margin={0.55} firstPageOnly>
                      <TranscriptDocument transcript={transcript} />
                    </Paper>
                  </div>
                </div>
              </div>
            </AppWindow>
          </motion.div>

          {/* floating résumé */}
          <motion.div
            initial={{ opacity: 0, x: -40, rotate: -6 }}
            animate={{ opacity: 1, x: 0, rotate: -4 }}
            transition={{ duration: 1.1, delay: 0.9, ease }}
            style={{ y: leftY }}
            className="absolute -left-6 top-24 hidden w-[230px] lg:block"
            aria-hidden
          >
            <Paper margin={0.5} firstPageOnly>
              <ResumeDocument resume={resume} />
            </Paper>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 1, delay: 1.05, ease }}
            style={{ y: rightY }}
            className="absolute -right-4 top-10 hidden lg:block"
            aria-hidden
          >
            <GpaCard transcript={transcript} />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, delay: 1.2, ease }}
            style={{ y: lowY }}
            className="absolute -left-10 bottom-10 hidden xl:block"
            aria-hidden
          >
            <ProgressCard transcript={transcript} />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, delay: 1.35, ease }}
            style={{ y: rightY }}
            className="absolute -right-10 bottom-0 hidden md:block"
            aria-hidden
          >
            <AssistantCard />
          </motion.div>
        </div>
        <p className="mt-8 text-center text-xs text-slate">Shown with a fictional student. Your records stay private by default.</p>
      </div>
    </section>
  );
}
