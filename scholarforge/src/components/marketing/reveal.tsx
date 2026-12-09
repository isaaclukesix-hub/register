"use client";
import { motion } from "motion/react";
import type { ReactNode } from "react";

/** Fades and lifts content into view once. Transform/opacity only. */
export function Reveal({ children, delay = 0, className, y = 18 }: { children: ReactNode; delay?: number; className?: string; y?: number }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.8, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="inline-flex items-center gap-2.5 text-[13px] font-medium text-ink/55">
      <span aria-hidden className="h-px w-6 bg-brand" />
      {children}
    </p>
  );
}
