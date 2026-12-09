import Link from "next/link";
import { Wordmark } from "@/components/brand/logo";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/#product", label: "Transcript builder" },
      { href: "/#product", label: "Résumé builder" },
      { href: "/#features", label: "GPA calculator" },
      { href: "/#features", label: "Writing assistant" },
      { href: "/#features", label: "PDF export" },
    ],
  },
  {
    title: "Templates",
    links: [
      { href: "/templates", label: "Transcript templates" },
      { href: "/templates?type=resume", label: "Résumé templates" },
      { href: "/templates?template=minimal&type=resume", label: "ATS-friendly résumé" },
    ],
  },
  {
    title: "Resources",
    links: [
      { href: "/resources#homeschool-transcripts", label: "Homeschool transcripts" },
      { href: "/resources#weighted-gpa", label: "Weighted vs. unweighted GPA" },
      { href: "/resources#first-resume", label: "Your first résumé" },
      { href: "/#how-it-works", label: "How it works" },
    ],
  },
  {
    title: "Support",
    links: [
      { href: "/#faq", label: "FAQ" },
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms" },
    ],
  },
];

export function MarketingFooter() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto grid max-w-[1120px] grid-cols-2 gap-x-6 gap-y-10 px-6 py-16 md:grid-cols-[1.3fr_repeat(4,1fr)] md:gap-12">
        <div className="col-span-2 max-w-xs md:col-span-1">
          <Wordmark />
          <p className="mt-4 text-sm leading-relaxed text-slate">
            Your achievements. Your future. Transcripts and résumés for homeschool, private, public and co-op students.
          </p>
        </div>
        {COLUMNS.map((c) => (
          <div key={c.title}>
            <h3 className="text-[13px] font-medium text-ink">{c.title}</h3>
            <ul className="mt-4 space-y-2.5">
              {c.links.map((l) => (
                <li key={l.label}>
                  <Link href={l.href} className="text-[13px] text-slate transition-colors hover:text-ink">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-[1120px] flex-col gap-2 px-6 py-6 text-xs text-slate sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} ScholarForge. All rights reserved.</p>
          <p>Documents created with ScholarForge are prepared by their authors. ScholarForge does not issue official transcripts.</p>
        </div>
      </div>
    </footer>
  );
}
