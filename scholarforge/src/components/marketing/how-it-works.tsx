import { Eyebrow, Reveal } from "./reveal";

const STEPS = [
  {
    title: "Build the record.",
    body: "Add courses year by year, or import an existing transcript, spreadsheet or CSV. Log activities, work and awards once.",
  },
  {
    title: "Shape the documents.",
    body: "Pick a template, set the grading scale and weighting, reorder sections, and tailor a résumé for each application.",
  },
  {
    title: "Export with confidence.",
    body: "Download print-ready PDFs with clear filenames, and save versions so you can always see what you sent.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-24 border-y border-line bg-mist/60 py-24 sm:py-32">
      <div className="mx-auto max-w-[1120px] px-6">
        <Reveal className="max-w-2xl">
          <Eyebrow>How it works</Eyebrow>
          <h2 className="mt-5 font-display text-[40px] leading-[1.04] tracking-[-0.02em] text-navy sm:text-[56px]">From scattered records to a finished packet.</h2>
        </Reveal>

        <ol className="mt-16 grid border-t border-navy/15 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <Reveal key={s.title} delay={0.1 + i * 0.12} y={12}>
              <li className="h-full border-b border-line py-8 md:border-b-0 md:border-l md:px-8 md:first:border-l-0 md:first:pl-0">
                <span className="font-display text-[56px] leading-none tracking-[-0.03em] text-brand/80">{i + 1}</span>
                <h3 className="mt-6 text-[20px] font-medium leading-snug tracking-tight text-navy">{s.title}</h3>
                <p className="mt-2.5 text-[15px] leading-relaxed text-ink/60">{s.body}</p>
              </li>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}
