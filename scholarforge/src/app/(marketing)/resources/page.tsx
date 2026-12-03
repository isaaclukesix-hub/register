import type { Metadata } from "next";
import Link from "next/link";
import { ProsePage } from "@/components/marketing/prose-page";
import { PLUS_MINUS_SCALE } from "@/lib/gpa/scales";

export const metadata: Metadata = {
  title: "Resources",
  description: "Practical guides to homeschool transcripts, weighted and unweighted GPA, and writing a first résumé in high school.",
};

export default function ResourcesPage() {
  return (
    <ProsePage title="Resources" intro="Short, practical guides for students and parents. They describe common practice; always follow the instructions of the school, program or employer you are applying to.">
      <nav aria-label="Guides" className="not-prose grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
        {[
          ["#homeschool-transcripts", "Homeschool transcripts"],
          ["#weighted-gpa", "Weighted vs. unweighted GPA"],
          ["#first-resume", "Your first résumé"],
        ].map(([href, label]) => (
          <a key={href} href={href} className="bg-white px-4 py-4 text-[14px] text-navy no-underline transition-colors hover:bg-mist">
            {label}
          </a>
        ))}
      </nav>

      <h2 id="homeschool-transcripts">Writing a homeschool transcript</h2>
      <p>
        For a homeschooled student, the parent or guardian usually acts as the school administrator and issues the transcript. A clear
        transcript typically includes:
      </p>
      <ul>
        <li>The student&apos;s name and expected graduation date, plus the school name you use for your homeschool.</li>
        <li>Every high school level course by year, with a grade and credit value for each.</li>
        <li>Courses taken elsewhere, such as co-op, online or community college classes, with the provider named.</li>
        <li>Cumulative GPA, total credits, and a description of the grading scale and any weighting.</li>
        <li>The administrator&apos;s name, a signature line and a date.</li>
      </ul>
      <p>
        One credit commonly represents a full-year course, often described as roughly 120 to 180 hours of work, and a half credit a
        one-semester course. Definitions vary, so state yours if a reader might ask.
      </p>
      <p className="callout">
        Homeschool rules differ by state and country. Some colleges also ask for course descriptions, reading lists or a counselor
        letter. ScholarForge helps you prepare the transcript; it does not certify or accredit it.
      </p>

      <h2 id="weighted-gpa">Weighted vs. unweighted GPA</h2>
      <p>
        <strong>Unweighted GPA</strong> converts each grade to quality points on a scale, usually 4.0, and averages them by credit.
        <strong> Weighted GPA</strong> adds extra points for more demanding courses, such as Honors, AP, IB or dual enrollment.
      </p>
      <h3>Worked example</h3>
      <table>
        <thead>
          <tr>
            <th>Course</th>
            <th>Grade</th>
            <th>Credits</th>
            <th>Unweighted</th>
            <th>Weighted</th>
          </tr>
        </thead>
        <tbody>
          <tr><td>AP Biology</td><td>B+</td><td>1.0</td><td>3.3</td><td>4.3</td></tr>
          <tr><td>Honors English</td><td>A</td><td>1.0</td><td>4.0</td><td>4.5</td></tr>
          <tr><td>Studio Art</td><td>A</td><td>0.5</td><td>4.0</td><td>4.0</td></tr>
        </tbody>
      </table>
      <p>
        Unweighted GPA = (3.3 × 1 + 4.0 × 1 + 4.0 × 0.5) ÷ 2.5 = <strong>3.72</strong>. Weighted GPA = (4.3 + 4.5 + 2.0) ÷ 2.5 ={" "}
        <strong>4.32</strong>.
      </p>
      <p>
        Schools differ in the bonus they award, whether they cap weighted grades, and how they treat pass/fail, incomplete and failing
        courses. That is why ScholarForge prints the policy on every transcript. A common plus/minus scale looks like this:
      </p>
      <table>
        <thead>
          <tr>
            <th>Letter</th>
            <th>Minimum %</th>
            <th>Points</th>
          </tr>
        </thead>
        <tbody>
          {PLUS_MINUS_SCALE.map((e) => (
            <tr key={e.letter}>
              <td>{e.letter}</td>
              <td>{e.minPercent}</td>
              <td>{e.points.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 id="first-resume">Your first résumé</h2>
      <p>Most high school résumés fit on one page. Start with what is true and specific, then make it concise.</p>
      <ol>
        <li><strong>Lead with action.</strong> Begin bullets with a verb: organized, tutored, built, managed, researched.</li>
        <li><strong>Be concrete.</strong> Name the group, the audience and the scale, using numbers only when you know them.</li>
        <li><strong>Tailor each version.</strong> A scholarship résumé emphasizes service and achievement; a job résumé emphasizes reliability and skills.</li>
        <li><strong>Keep it readable.</strong> For online job applications, a single-column layout with standard headings is easiest for screening software.</li>
        <li><strong>Protect your privacy.</strong> A city and state is usually enough; you rarely need a street address, and never include a date of birth or ID numbers.</li>
      </ol>
      <p>
        Ready to try it? <Link href="/sign-up">Create your profile</Link> or browse the <Link href="/templates?type=resume">résumé templates</Link>.
      </p>
    </ProsePage>
  );
}
