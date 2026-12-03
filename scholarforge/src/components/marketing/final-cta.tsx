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
            You&apos;ve done the work. Now show the world.
          </h2>
          <p className="mx-auto mt-6 max-w-md text-[16.5px] text-ink/60">Everything you&apos;ve accomplished. Everything you&apos;re becoming.</p>
          <ButtonLink href="/sign-up" size="lg" variant="dark" className="group mt-10">
            Build Your Future <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
          </ButtonLink>
        </Reveal>
      </div>
    </section>
  );
}
