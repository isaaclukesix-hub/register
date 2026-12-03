import { Check, RefreshCw, Sparkles, X } from "lucide-react";
import type { Transcript } from "@/types";
import { computeGpa, computeGraduationProgress, computeTermGpas, formatCredits, formatGpa } from "@/lib/gpa/engine";
import { cn } from "@/lib/utils";

export function GpaCard({ transcript, className }: { transcript: Transcript; className?: string }) {
  const overall = computeGpa(transcript.courses, transcript.policy);
  const rows = computeTermGpas(transcript.terms, transcript.courses, transcript.policy).filter((r) => r.includedCount > 0);
  const max = 5;
  return (
    <div className={cn("w-[260px] rounded-xl border border-white/70 bg-white/90 p-4 shadow-float backdrop-blur", className)}>
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate">Cumulative GPA</p>
        <span className="rounded bg-ice px-1.5 py-0.5 text-[10px] font-medium text-brand">Live</span>
      </div>
      <div className="mt-2 flex items-end gap-5">
        <div>
          <p className="font-display text-[40px] leading-none tracking-tight text-navy">{formatGpa(overall.weighted)}</p>
          <p className="mt-1 text-[11px] text-slate">Weighted</p>
        </div>
        <div>
          <p className="font-display text-[28px] leading-none tracking-tight text-ink/70">{formatGpa(overall.unweighted)}</p>
          <p className="mt-1 text-[11px] text-slate">Unweighted</p>
        </div>
      </div>
      <div className="mt-4 flex h-16 items-end gap-2" aria-hidden>
        {rows.map((r) => (
          <div key={r.term.id} className="flex flex-1 flex-col items-center gap-1">
            <div className="relative w-full overflow-hidden rounded-[3px] bg-ice" style={{ height: 52 }}>
              <div
                className="absolute inset-x-0 bottom-0 rounded-[3px] bg-gradient-to-t from-brand to-electric"
                style={{ height: `${((r.weighted ?? 0) / max) * 100}%` }}
              />
            </div>
            <span className="text-[9px] text-slate">{r.term.label.split(" ")[0]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProgressRing({ value, size = 64, stroke = 6 }: { value: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} stroke="#EAF4FF" strokeWidth={stroke} fill="none" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke="url(#ring)"
        strokeWidth={stroke}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - Math.min(1, Math.max(0, value)))}
      />
      <defs>
        <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#60A5FA" />
          <stop offset="1" stopColor="#2563EB" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function ProgressCard({ transcript, className }: { transcript: Transcript; className?: string }) {
  const progress = computeGraduationProgress(transcript.courses, transcript.requirements, transcript.policy);
  const overall = computeGpa(transcript.courses, transcript.policy);
  return (
    <div className={cn("w-[250px] rounded-xl border border-white/70 bg-white/90 p-4 shadow-float backdrop-blur", className)}>
      <div className="flex items-center gap-3.5">
        <div className="relative">
          <ProgressRing value={progress.percent} />
          <span className="absolute inset-0 flex items-center justify-center text-[13px] font-semibold text-navy">
            {Math.round(progress.percent * 100)}%
          </span>
        </div>
        <div>
          <p className="text-[13px] font-medium text-ink">Graduation progress</p>
          <p className="text-[11px] text-slate">
            {formatCredits(overall.creditsEarned)} credits earned · {formatCredits(progress.requiredTotal)} required in core
          </p>
        </div>
      </div>
      <div className="mt-3.5 space-y-1.5">
        {progress.items.slice(0, 3).map((i) => (
          <div key={i.requirement.id} className="flex items-center gap-2 text-[11px]">
            <span className="w-20 truncate text-slate">{i.requirement.subject}</span>
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-ice">
              <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, (i.earned / i.requirement.required) * 100)}%` }} />
            </div>
            <span className="w-8 text-right tabular-nums text-ink/70">
              {i.earned}/{i.requirement.required}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AssistantCard({
  className,
  before = "Was in robotics club and helped new members",
  after = "Mentored six first-year members of a 12-person robotics team through weekly build sessions",
}: {
  className?: string;
  before?: string;
  after?: string;
}) {
  return (
    <div className={cn("w-[300px] rounded-xl border border-white/70 bg-white/92 p-4 shadow-float backdrop-blur", className)}>
      <div className="flex items-center gap-2">
        <span className="flex size-6 items-center justify-center rounded-md bg-gradient-to-br from-brand to-electric text-white">
          <Sparkles className="size-3.5" />
        </span>
        <p className="text-[12px] font-medium text-ink">Strengthen this bullet</p>
      </div>
      <p className="mt-3 text-[12px] text-slate line-through decoration-slate/40">{before}</p>
      <p className="mt-1.5 rounded-md bg-ice/70 px-2 py-1.5 text-[12px] leading-snug text-navy">{after}</p>
      <p className="mt-2 text-[10.5px] text-slate">Uses only details you provided. Nothing is invented.</p>
      <div className="mt-3 flex gap-1.5">
        <span className="inline-flex h-6 items-center gap-1 rounded-md bg-navy px-2 text-[11px] font-medium text-white">
          <Check className="size-3" /> Accept
        </span>
        <span className="inline-flex h-6 items-center gap-1 rounded-md border border-line px-2 text-[11px] text-ink">
          <X className="size-3" /> Reject
        </span>
        <span className="inline-flex h-6 items-center gap-1 rounded-md border border-line px-2 text-[11px] text-ink">
          <RefreshCw className="size-3" /> Regenerate
        </span>
      </div>
    </div>
  );
}

/** A window frame to present app surfaces. */
export function AppWindow({ children, className, title = "scholarforge.app" }: { children: React.ReactNode; className?: string; title?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-xl border border-white/80 bg-white/80 shadow-float backdrop-blur", className)}>
      <div className="flex h-9 items-center gap-1.5 border-b border-line/80 bg-white/70 px-3">
        <span className="size-2.5 rounded-full bg-slate-200" />
        <span className="size-2.5 rounded-full bg-slate-200" />
        <span className="size-2.5 rounded-full bg-slate-200" />
        <span className="mx-auto rounded-md bg-mist px-3 py-0.5 text-[11px] text-slate">{title}</span>
        <span className="w-10" />
      </div>
      {children}
    </div>
  );
}
