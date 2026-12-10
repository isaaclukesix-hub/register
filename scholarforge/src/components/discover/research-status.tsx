"use client";
/**
 * Live research progress shown above results that are already usable. Every
 * line is an activity the server reported; nothing here is simulated or timed.
 */
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown, Loader2, RotateCcw, Square, X } from "lucide-react";
import { duration, ease } from "@/lib/motion/tokens";
import { cn } from "@/lib/utils";
import type { ResearchState } from "./use-discovery";

export function ResearchStatus({
  research,
  onCancel,
  onRetry,
  onDeep,
}: {
  research: ResearchState;
  onCancel: () => void;
  onRetry: () => void;
  /** Founder testing only. */
  onDeep?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const acts = research.activities;
  const running = acts.filter((a) => a.status === "start");
  const finished = acts.filter((a) => a.status !== "start");
  const confirmed = research.summary?.verified ?? 0;

  if (research.status === "unavailable") {
    return (
      <p className="mt-5 rounded-xl border border-line bg-white px-4 py-3 text-[13px] text-slate" role="status">
        {research.message}
      </p>
    );
  }

  const title =
    research.status === "running"
      ? "Searching official sources for more scholarships"
      : research.status === "done"
        ? confirmed
          ? `Live research confirmed ${confirmed} program${confirmed === 1 ? "" : "s"} on official pages`
          : research.summary?.topicsReused && !research.summary.topicsSearched
            ? "Your topics were researched recently, so the verified results already found are included"
            : "Live research finished without confirming new programs"
        : research.status === "cancelled"
          ? "Research stopped"
          : "Research ran into a problem";

  const stopped = research.summary?.stopped;
  const note =
    research.message ??
    (stopped === "timeout"
      ? "It reached its time limit. Results found so far are kept."
      : stopped && stopped.startsWith("budget")
        ? "It reached this session's research limit. Results found so far are kept."
        : stopped === "daily_limit"
          ? "Live research reached today's limit."
          : null);

  return (
    <section aria-label="Live research" className="mt-5 rounded-2xl border border-line bg-white px-4 py-3.5 shadow-[0_1px_0_rgb(15_23_42/0.03)]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="flex size-5 items-center justify-center" aria-hidden>
          {research.status === "running" ? (
            <Loader2 className="size-4 animate-spin text-brand" />
          ) : research.status === "done" ? (
            <Check className="size-4 text-emerald-600" strokeWidth={2.5} />
          ) : (
            <X className="size-4 text-amber-600" />
          )}
        </span>
        <p className="min-w-0 flex-1 text-[14px] font-medium text-ink" aria-live="polite">
          {title}
        </p>
        <div className="flex items-center gap-1">
          {research.status === "running" ? (
            <button type="button" onClick={onCancel} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] text-slate hover:bg-mist hover:text-ink">
              <Square className="size-3" /> Stop research
            </button>
          ) : research.status === "failed" || research.status === "cancelled" ? (
            <button type="button" onClick={onRetry} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] text-slate hover:bg-mist hover:text-ink">
              <RotateCcw className="size-3" /> Try again
            </button>
          ) : null}
          {onDeep && research.status !== "running" ? (
            <button type="button" onClick={onDeep} className="h-8 rounded-lg bg-navy px-2.5 text-[12px] font-medium text-white hover:bg-ink">
              Run deep research
            </button>
          ) : null}
          {acts.length ? (
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12.5px] text-slate hover:bg-mist hover:text-ink"
            >
              {finished.length}/{acts.length} checks <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
            </button>
          ) : null}
        </div>
      </div>
      {note ? <p className="mt-1 pl-8 text-[12.5px] text-slate">{note}</p> : null}

      {/* What is happening right now: only activities the server reported as started. */}
      <ul className="mt-1.5 space-y-1 pl-8 text-[13px] text-slate">
        <AnimatePresence initial={false}>
          {running.slice(0, 3).map((a) => (
            <motion.li
              key={a.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: duration.standard, ease: ease.out }}
              className="truncate"
            >
              {a.label}
              {a.detail ? <span className="text-slate/80">: {a.detail}</span> : null}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      {open ? (
        <ol className="mt-3 max-h-64 space-y-1 overflow-y-auto border-t border-line pl-8 pt-3 text-[12.5px]">
          {acts.map((a) => (
            <li key={a.id} className="flex gap-2">
              <span className="w-14 shrink-0 text-slate">
                {a.status === "start" ? "Running" : a.status === "done" ? "Done" : a.status === "failed" ? "Failed" : "Skipped"}
              </span>
              <span className="min-w-0 text-ink/80">
                {a.label}
                {a.detail ? <span className="text-slate">: {a.detail}</span> : null}
              </span>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
