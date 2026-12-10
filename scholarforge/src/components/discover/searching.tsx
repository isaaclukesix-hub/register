"use client";
import { AnimatePresence, motion } from "motion/react";
import { Check, Loader2, X } from "lucide-react";
import { STAGE_LABELS, type StageId } from "@/lib/scholarships/providers";
import { duration, ease } from "@/lib/motion/tokens";
import type { SearchState } from "./use-discovery";

const ORDER: StageId[] = ["profile", "sources", "verify", "eligibility", "rank"];

/** Shows the stages the server reports, as they happen. Nothing here is simulated. */
export function Searching({ state, onCancel, onRetry, onBack }: { state: SearchState; onCancel: () => void; onRetry: () => void; onBack: () => void }) {
  const running = state.phase === "running";
  const stages = running ? state.stages : {};
  const sources = state.phase === "running" || state.phase === "done" ? state.sources : [];
  return (
    <div className="relative flex min-h-[calc(100dvh-4rem)] items-center justify-center overflow-hidden px-5">
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 size-[640px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(96_165_250/0.22),transparent)] motion-safe:animate-[pulse_4s_ease-in-out_infinite]" />
      <div className="relative w-full max-w-[460px]" aria-live="polite">
        {state.phase === "error" || state.phase === "cancelled" ? (
          <div className="text-center">
            <h1 className="font-display text-[38px] leading-tight text-navy">{state.phase === "error" ? "The search didn't finish." : "Search cancelled."}</h1>
            <p className="mt-3 text-[15px] text-slate">{state.phase === "error" ? state.message : "Your answers are still here."}</p>
            <div className="mt-8 flex justify-center gap-3">
              <button type="button" onClick={onRetry} className="h-11 rounded-xl bg-navy px-5 text-[14.5px] font-medium text-white">Try again</button>
              <button type="button" onClick={onBack} className="h-11 rounded-xl px-4 text-[14px] text-slate hover:text-ink">Edit answers</button>
            </div>
          </div>
        ) : (
          <>
            <h1 className="text-center font-display text-[38px] leading-[1.05] tracking-[-0.02em] text-navy sm:text-[46px]">Finding scholarships for you</h1>
            {running && !Object.keys(stages).length ? (
              <p className="mt-10 flex items-center justify-center gap-2 text-[14px] text-slate">
                <Loader2 className="size-4 animate-spin" /> Sending your answers to the search…
              </p>
            ) : null}
            <ol className="mt-10 space-y-3.5">
              {ORDER.map((id) => {
                const s = stages[id];
                return (
                  <AnimatePresence key={id}>
                    {s ? (
                      <motion.li initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: duration.standard, ease: ease.out }} className="flex items-start gap-3 text-[15px]">
                        <span className="mt-0.5 flex size-5 items-center justify-center">
                          {s.status === "done" ? <Check className="size-4 text-brand" strokeWidth={2.5} /> : <Loader2 className="size-4 animate-spin text-slate" />}
                        </span>
                        <span>
                          <span className={s.status === "done" ? "text-ink" : "text-ink/70"}>{STAGE_LABELS[id]}</span>
                          {s.detail ? <span className="block text-[13px] text-slate">{s.detail}</span> : null}
                          {id === "sources" && sources.length ? (
                            <span className="mt-1 block space-y-0.5 text-[13px] text-slate">
                              {sources.map((x) => (
                                <span key={x.provider} className="block">{x.label}: {x.status === "ok" ? `${x.count} record${x.count === 1 ? "" : "s"}` : x.status === "timeout" ? "timed out" : "unavailable"}</span>
                              ))}
                            </span>
                          ) : null}
                        </span>
                      </motion.li>
                    ) : null}
                  </AnimatePresence>
                );
              })}
            </ol>
            {running ? (
              <div className="mt-10 text-center">
                <button type="button" onClick={onCancel} className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-[13.5px] text-slate hover:text-ink"><X className="size-3.5" /> Cancel</button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
