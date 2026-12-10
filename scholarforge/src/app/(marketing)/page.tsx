import { Hero } from "@/components/marketing/hero";
import { Matching } from "@/components/marketing/matching";
import { Trust } from "@/components/marketing/trust";
import { ProductDemo } from "@/components/marketing/demo-section";
import { Features } from "@/components/marketing/features";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { LazyTemplateGallery } from "@/components/marketing/lazy-sections";
import { Faq } from "@/components/marketing/faq";
import { FinalCta } from "@/components/marketing/final-cta";
import { Eyebrow, Reveal } from "@/components/marketing/reveal";

export default function HomePage() {
  return (
    <>
      <Hero />
      <HowItWorks />
      <Matching />
      <Trust />
      <ProductDemo />
      <Features />
      <section id="templates" className="scroll-mt-24 py-24 sm:py-32">
        <div className="mx-auto max-w-[1120px] px-6">
          <Reveal className="mb-12 max-w-2xl">
            <Eyebrow>Templates</Eyebrow>
            <h2 className="mt-5 font-display text-[40px] leading-[1.04] tracking-[-0.02em] text-navy sm:text-[56px]">Six ways to look your best.</h2>
            <p className="mt-4 text-[16.5px] text-ink/60">Designed with registrars, admissions readers and hiring managers in mind.</p>
          </Reveal>
          <LazyTemplateGallery />
        </div>
      </section>
      <Faq />
      <FinalCta />
    </>
  );
}
