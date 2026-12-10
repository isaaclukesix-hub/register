"use client";
import { motion } from "motion/react";
import { duration, ease } from "@/lib/motion/tokens";
import { Eyebrow, Reveal } from "./reveal";

const RELATED = ["Entrepreneurship", "Business", "Economics", "Financial literacy", "Leadership", "Community education"];

/** Explains the concept graph with the same example the matching engine uses. */
export function Matching() {
  return (
    <section id="matching" className="scroll-mt-24 overflow-x-clip py-24 sm:py-32">
      <div className="mx-auto grid max-w-[1120px] items-center gap-14 px-6 lg:grid-cols-[1fr_1.1fr]">
        <Reveal>
          <Eyebrow>Personal matching</Eyebrow>
          <h2 className="mt-5 font-display text-[40px] leading-[1.04] tracking-[-0.02em] text-navy text-balance sm:text-[56px]">One activity says more than you think.</h2>
          <p className="mt-5 max-w-md text-[16px] leading-relaxed text-ink/60">
            ScholarForge connects what you do to the themes scholarships look for. A finance club isn’t only a club: it points to business, economics, leadership and more. Every match comes with the reasons behind it, so you can judge it yourself.
          </p>
          <p className="mt-4 max-w-md text-[14px] leading-relaxed text-ink/50">
            Fit describes how closely a scholarship matches your profile. It is never a prediction of whether you’ll win.
          </p>
        </Reveal>
        <div className="relative mx-auto w-full max-w-[520px]">
          <div className="absolute -inset-8 -z-10 rounded-[32px] atmosphere-soft opacity-80" />
          <div className="rounded-2xl border border-line bg-white p-6 sm:p-8">
            <motion.div initial={{ opacity: 0, scale: 0.96 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: duration.reveal, ease: ease.out }} className="mx-auto w-fit rounded-xl bg-navy px-4 py-2.5 text-[14px] font-medium text-white">
              Founded a finance club
            </motion.div>
            <svg aria-hidden className="mx-auto my-1 block h-10 w-full" viewBox="0 0 400 40" preserveAspectRatio="none">
              {RELATED.map((_, i) => (
                <motion.path key={i} d={`M200 0 C200 22, ${35 + i * 66} 18, ${35 + i * 66} 40`} fill="none" stroke="currentColor" className="text-line" strokeWidth={1.25}
                  initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.5, delay: 0.25 + i * 0.05, ease: ease.out }} />
              ))}
            </svg>
            <ul className="flex flex-wrap justify-center gap-2">
              {RELATED.map((c, i) => (
                <motion.li key={c} initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: duration.standard, delay: 0.5 + i * 0.06, ease: ease.out }}
                  className="rounded-full border border-line bg-mist/60 px-3 py-1.5 text-[13px] text-ink">
                  {c}
                </motion.li>
              ))}
            </ul>
            <p className="mt-6 border-t border-line pt-4 text-center text-[12.5px] text-slate">Your profile grows as you add to it, and your matches update with it.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
