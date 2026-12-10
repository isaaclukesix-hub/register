"use client";
/**
 * Reusable motion primitives built on the tokens. All animate transform and
 * opacity only, and all respect reduced motion through <MotionProvider>
 * (reducedMotion="user"), which removes transform animations.
 */
import { AnimatePresence, motion, type HTMLMotionProps, type Variants } from "motion/react";
import type { ReactNode } from "react";
import { duration, ease, travel } from "@/lib/motion/tokens";

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: travel.md },
  show: { opacity: 1, y: 0, transition: { duration: duration.reveal, ease: ease.out } },
};

/** Fades and lifts content in once when it scrolls into view. */
export function Reveal({ children, delay = 0, ...rest }: { children: ReactNode; delay?: number } & HTMLMotionProps<"div">) {
  return (
    <motion.div initial={{ opacity: 0, y: travel.md }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-64px" }} transition={{ duration: duration.reveal, delay, ease: ease.out }} {...rest}>
      {children}
    </motion.div>
  );
}

/** Staggers direct <StaggerItem> children. */
export function Stagger({ children, gap = 0.06, delay = 0, ...rest }: { children: ReactNode; gap?: number; delay?: number } & HTMLMotionProps<"div">) {
  return (
    <motion.div initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: gap, delayChildren: delay } } }} {...rest}>
      {children}
    </motion.div>
  );
}
export function StaggerItem({ children, ...rest }: { children: ReactNode } & HTMLMotionProps<"div">) {
  return (
    <motion.div variants={fadeUp} {...rest}>
      {children}
    </motion.div>
  );
}

/** Swaps keyed content with a coordinated fade and short vertical move (questionnaire steps). */
export function StepTransition({ stepKey, direction = 1, children }: { stepKey: string; direction?: 1 | -1; children: ReactNode }) {
  return (
    <AnimatePresence mode="wait" initial={false} custom={direction}>
      <motion.div
        key={stepKey}
        custom={direction}
        variants={{
          enter: (d: number) => ({ opacity: 0, y: travel.lg * d }),
          center: { opacity: 1, y: 0, transition: { duration: duration.question, ease: ease.out } },
          exit: (d: number) => ({ opacity: 0, y: -travel.md * d, transition: { duration: duration.question * 0.6, ease: ease.in } }),
        }}
        initial="enter"
        animate="center"
        exit="exit"
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/** Height expand/collapse for disclosure content. */
export function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1, transition: { duration: duration.standard, ease: ease.out } }}
          exit={{ height: 0, opacity: 0, transition: { duration: duration.standard * 0.8, ease: ease.in } }}
          style={{ overflow: "hidden" }}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/** Smooth progress bar (0–1). */
export function ProgressBar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={`h-[3px] overflow-hidden rounded-full bg-navy/10 ${className ?? ""}`} role="presentation">
      <motion.div className="h-full origin-left rounded-full bg-brand" animate={{ scaleX: Math.max(0, Math.min(1, value)) }} transition={{ duration: duration.standard, ease: ease.out }} />
    </div>
  );
}
