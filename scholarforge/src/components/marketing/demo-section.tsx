import { Eyebrow, Reveal } from "./reveal";
import { LazyProductDemo } from "./lazy-sections";

/** Server-rendered heading for the document demo; the interactive part loads lazily. */
export function ProductDemo() {
  return (
    <section id="documents" className="relative scroll-mt-24 py-24 sm:py-32">
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,#fff,#f5f8fd_30%,#f5f8fd_70%,#fff)]" />
      <div className="mx-auto max-w-[1120px] px-6">
        <Reveal className="mx-auto max-w-2xl text-center">
          <Eyebrow>When it’s time to apply</Eyebrow>
          <h2 className="mt-5 font-display text-[40px] leading-[1.04] tracking-[-0.02em] text-navy sm:text-[56px]">
            Your transcript and résumé, ready for every application.
          </h2>
          <p className="mt-4 text-[16.5px] text-ink/60">
            Many scholarships ask for a transcript and a résumé. Build both once and reuse them. Try it here: this runs the same
            engine as the app, with a fictional student and nothing saved.{" "}
            <a href="/demo" className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
              Or open the full sample workspace.
            </a>
          </p>
        </Reveal>
        <LazyProductDemo />
      </div>
    </section>
  );
}
