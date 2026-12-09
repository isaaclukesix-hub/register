import { Eyebrow, Reveal } from "./reveal";

const STRANDS = [
  { title: "Academics", body: "Every course, grade, credit and level across all four years, plus summer and dual enrollment." },
  { title: "Leadership", body: "Captaincies, officer roles, and the times you organized an event or mentored someone." },
  { title: "Volunteering", body: "Service hours logged once, with the organizations and responsibilities behind them." },
  { title: "Employment", body: "Part-time jobs, internships and family-business work described in a professional voice." },
  { title: "Awards", body: "Honors, competition results and certifications, each with the date and the issuer." },
  { title: "Activities", body: "Clubs, athletics, arts, and independent projects that show what you care about." },
];

export function ProductIntro() {
  return (
    <section id="product" className="relative scroll-mt-24 py-24 sm:py-36">
      <div className="mx-auto grid max-w-[1120px] gap-16 px-6 lg:grid-cols-[1fr_1.1fr] lg:gap-24">
        <div className="lg:sticky lg:top-32 lg:self-start">
          <Reveal>
            <Eyebrow>One profile</Eyebrow>
            <h2 className="mt-5 font-display text-[44px] leading-[1.02] tracking-[-0.02em] text-navy sm:text-[64px] text-balance">
              Four years of work. <span className="text-ink/45">One extraordinary story.</span>
            </h2>
            <p className="mt-6 max-w-md text-[16.5px] leading-relaxed text-ink/65 text-pretty">
              High school leaves a trail of report cards, certificates, volunteer logs and half-finished lists. ScholarForge gathers it
              into one private profile, then turns it into the transcript and résumés each opportunity asks for.
            </p>
            <p className="mt-4 max-w-md text-[16.5px] leading-relaxed text-ink/65">
              Enter something once. Use it everywhere.
            </p>
          </Reveal>
        </div>

        <ol className="border-t border-line">
          {STRANDS.map((s, i) => (
            <Reveal key={s.title} delay={i * 0.04} y={12}>
              <li className="grid grid-cols-[3rem_1fr] gap-x-4 border-b border-line py-6 sm:grid-cols-[3rem_10rem_1fr]">
                <span className="pt-1 font-mono text-[11px] tabular-nums text-slate">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="font-display text-[26px] leading-none tracking-[-0.01em] text-navy">{s.title}</h3>
                <p className="col-start-2 mt-2 max-w-md text-[15px] leading-relaxed text-ink/60 sm:col-start-3 sm:mt-0">{s.body}</p>
              </li>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}
