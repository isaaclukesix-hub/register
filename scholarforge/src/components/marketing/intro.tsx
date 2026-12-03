import { Award, BookOpen, Briefcase, HeartHandshake, Medal, Users } from "lucide-react";
import { Eyebrow, Reveal } from "./reveal";

const STRANDS = [
  { icon: BookOpen, title: "Academics", body: "Every course, grade, credit and level across all four years, plus summer and dual enrollment." },
  { icon: Users, title: "Leadership", body: "Captaincies, officer roles, and the times you organized an event or mentored someone." },
  { icon: HeartHandshake, title: "Volunteering", body: "Service hours logged once, with the organizations and responsibilities behind them." },
  { icon: Briefcase, title: "Employment", body: "Part-time jobs, internships and family-business work described in a professional voice." },
  { icon: Award, title: "Awards", body: "Honors, competition results and certifications, each with the date and the issuer." },
  { icon: Medal, title: "Activities", body: "Clubs, athletics, arts, and independent projects that show what you care about." },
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

        <ol className="relative">
          <span aria-hidden className="absolute left-[19px] top-3 bottom-3 w-px bg-gradient-to-b from-electric/0 via-electric/50 to-electric/0" />
          {STRANDS.map((s, i) => (
            <Reveal key={s.title} delay={i * 0.04}>
              <li className="relative grid grid-cols-[40px_1fr] gap-5 border-b border-line py-7 last:border-0">
                <span className="relative z-10 flex size-10 items-center justify-center rounded-full border border-line bg-white text-brand shadow-[0_1px_2px_rgb(15_23_42/0.06)]">
                  <s.icon className="size-[18px]" strokeWidth={1.75} />
                </span>
                <div>
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-[11px] text-slate">0{i + 1}</span>
                    <h3 className="text-xl tracking-tight text-navy">{s.title}</h3>
                  </div>
                  <p className="mt-1.5 max-w-md text-[15px] leading-relaxed text-ink/60">{s.body}</p>
                </div>
              </li>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}
