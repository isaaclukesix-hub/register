import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Reveal } from "./reveal";

export function FinalCta() {
  return (
    <section className="px-3 pb-3">
      <div className="relative mx-auto overflow-hidden rounded-[28px] px-6 py-28 text-center sm:py-40">
        <div className="atmosphere absolute inset-0 -z-10" />
        <div className="hairline-grid absolute inset-0 -z-10 opacity-50" />
        <div className="grain -z-10" />
        <Reveal>
          <h2 className="mx-auto max-w-3xl font-display text-[46px] leading-[1] tracking-[-0.025em] text-navy sm:text-[80px] text-balance">
            Find scholarships made for you.
          </h2>
          <p className="mx-auto mt-6 max-w-md text-[16.5px] text-ink/60">Free discovery. No account needed to see your results. Your answers stay private.</p>
          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <ButtonLink href="/discover" size="lg" variant="dark" className="group">
              Find My Scholarships <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
            </ButtonLink>
            <ButtonLink href="/demo" native size="lg" variant="ghost">
              Explore a sample workspace
            </ButtonLink>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
