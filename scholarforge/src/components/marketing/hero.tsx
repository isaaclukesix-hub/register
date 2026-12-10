import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { HeroDemo } from "./hero-demo";

/**
 * The hero's text uses CSS entrance animations (animate-rise) rather than JS, so
 * it paints before hydration. prefers-reduced-motion collapses them (globals.css).
 */
const delay = (ms: number) => ({ animationDelay: `${ms}ms` });

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="atmosphere absolute inset-0 -z-20" />
      <div className="hairline-grid absolute inset-x-0 top-0 -z-10 h-[900px] opacity-60" />
      <div className="grain -z-10" />

      <div className="mx-auto max-w-[1180px] px-5 pb-16 pt-32 sm:pt-40">
        <div className="mx-auto flex max-w-4xl flex-col items-center text-center">
          <h1 className="animate-rise font-display text-[48px] leading-[0.98] tracking-[-0.025em] text-navy text-balance sm:text-[76px] lg:text-[96px]">
            Find scholarships made for <em className="not-italic text-brand-700">you.</em>
          </h1>

          <p className="mt-7 max-w-2xl animate-rise text-[17px] leading-relaxed text-ink/65 text-pretty sm:text-lg" style={delay(120)}>
            Your grades, interests, experiences, and ambitions make you unique. Discover scholarships that match who you are and where you want to go.
          </p>

          <div className="mt-9 flex w-full animate-rise flex-col items-center gap-3 sm:w-auto sm:flex-row" style={delay(220)}>
            <ButtonLink href="/discover" size="lg" variant="dark" className="group w-full max-w-72 sm:w-auto">
              Find My Scholarships
              <ArrowRight className="transition-transform duration-150 group-hover:translate-x-0.5" />
            </ButtonLink>
            <ButtonLink href="#how-it-works" native size="lg" variant="secondary" className="w-full max-w-72 sm:w-auto">
              See How It Works
            </ButtonLink>
          </div>
          <p className="mt-5 animate-rise text-[13px] text-ink/55" style={delay(300)}>
            Free discovery. Personalized results. Real opportunities.
          </p>
        </div>

        <div className="relative mx-auto mt-14 max-w-[960px] animate-rise sm:mt-20" style={delay(380)}>
          <div className="absolute -inset-10 -z-10 rounded-[40px] atmosphere-soft opacity-70" />
          <HeroDemo />
        </div>
      </div>
    </section>
  );
}
