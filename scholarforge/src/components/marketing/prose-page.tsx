import type { ReactNode } from "react";

export function ProsePage({ title, intro, children, updated }: { title: string; intro?: string; children: ReactNode; updated?: string }) {
  return (
    <div className="relative">
      <div className="atmosphere-soft absolute inset-x-0 top-0 -z-10 h-[420px]" />
      <article className="mx-auto max-w-[720px] px-6 pb-28 pt-36 sm:pt-44">
        <h1 className="font-display text-[48px] leading-[1] tracking-[-0.025em] text-navy sm:text-[68px]">{title}</h1>
        {intro ? <p className="mt-5 text-[17px] leading-relaxed text-ink/60">{intro}</p> : null}
        {updated ? <p className="mt-3 text-xs text-slate">Last updated {updated}</p> : null}
        <div className="prose-sf mt-14">{children}</div>
      </article>
    </div>
  );
}
