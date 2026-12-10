import { Eyebrow, Reveal } from "./reveal";

const STEPS = [
  {
    title: "Tell us about you.",
    body: "One question at a time: your year, grades, college plans and what you do outside class. Describe activities in your own words and confirm what we understood. Skip anything you like.",
  },
  {
    title: "See what fits, and why.",
    body: "Scholarships ranked by how well they match your profile, each with the reasons, the eligibility you’ve met, what still needs confirming, the award, the deadline and the official link.",
  },
  {
    title: "Stay organized.",
    body: "Save the ones worth your time. Each application gets a checklist from its official requirements, a place for essays and recommenders, and your transcript and résumé when you need them.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-24 border-y border-line bg-mist/60 py-24 sm:py-32">
      <div className="mx-auto max-w-[1120px] px-6">
        <Reveal className="max-w-2xl">
          <Eyebrow>How it works</Eyebrow>
          <h2 className="mt-5 font-display text-[40px] leading-[1.04] tracking-[-0.02em] text-navy text-balance sm:text-[56px]">A few minutes of questions. Results that are actually about you.</h2>
          <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-ink/60">No account needed to see your results. Your answers stay in this browser unless you choose to save them.</p>
        </Reveal>

        <ol className="mt-16 grid border-t border-navy/15 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="h-full border-b border-line py-8 md:border-b-0 md:border-l md:px-8 md:first:border-l-0 md:first:pl-0">
              <Reveal delay={0.08 + i * 0.1} y={12}>
                <span className="font-display text-[56px] leading-none tracking-[-0.03em] text-brand/80">{i + 1}</span>
                <h3 className="mt-6 text-[20px] font-medium leading-snug tracking-tight text-navy">{s.title}</h3>
                <p className="mt-2.5 text-[15px] leading-relaxed text-ink/60">{s.body}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
