import { CalendarClock, ExternalLink, ShieldCheck, UserCheck } from "lucide-react";
import { Eyebrow, Reveal } from "./reveal";

const POINTS = [
  { icon: ExternalLink, title: "Official sources", body: "Every scholarship links to the provider’s own page, so you apply where it counts." },
  { icon: CalendarClock, title: "Checked and dated", body: "Each listing shows when its details were last verified. Closed deadlines are left out." },
  { icon: UserCheck, title: "Honest eligibility", body: "What you clearly meet, what you don’t, and what you need to confirm are kept separate." },
  { icon: ShieldCheck, title: "Private by default", body: "No account needed. Sensitive details are only used if you choose to share them." },
];

export function Trust() {
  return (
    <section className="border-y border-line bg-mist/60 py-24 sm:py-28">
      <div className="mx-auto max-w-[1120px] px-6">
        <Reveal className="max-w-2xl">
          <Eyebrow>Real opportunities</Eyebrow>
          <h2 className="mt-5 font-display text-[40px] leading-[1.04] tracking-[-0.02em] text-navy text-balance sm:text-[52px]">If it’s not real, it’s not on your list.</h2>
        </Reveal>
        <ul className="mt-12 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {POINTS.map((p, i) => (
            <li key={p.title} className="bg-white">
              <Reveal delay={0.05 * i} y={10} className="h-full p-6">
                <p.icon className="size-5 text-brand" strokeWidth={1.75} />
                <h3 className="mt-4 text-[16px] font-medium text-navy">{p.title}</h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-ink/60">{p.body}</p>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
