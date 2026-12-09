import type { CSSProperties } from "react";
import type { Transcript } from "@/types";
import { COURSE_LEVELS, ISSUERS, SCHOOL_TYPES, SEMESTERS } from "@/types";
import {
  computeGpa,
  computeGraduationProgress,
  computeTermGpas,
  evaluateCourse,
  formatCredits,
  formatGpa,
} from "@/lib/gpa/engine";
import { FONT_STACKS, getTemplate } from "@/lib/documents/templates";
import { formatMonth } from "@/lib/utils";

/**
 * Pure, server-renderable transcript. Used by the editor preview, template
 * gallery, marketing visuals and the PDF service.
 */
export function TranscriptDocument({ transcript, generatedOn }: { transcript: Transcript; generatedOn?: string }) {
  const t = transcript;
  const tpl = getTemplate(t.appearance.templateId);
  const v = t.visibility;
  const p = t.policy;
  const overall = computeGpa(t.courses, p);
  const termRows = computeTermGpas(t.terms, t.courses, p).filter(
    (r) => r.courseCount > 0 || ["grade_9", "grade_10", "grade_11", "grade_12"].includes(r.term.kind),
  );
  const progress = computeGraduationProgress(t.courses, t.requirements, p);
  const issuer = ISSUERS.find((i) => i.value === t.issuer) ?? ISSUERS[0];
  const schoolType = SCHOOL_TYPES.find((s) => s.value === t.school.type)?.label;
  const levelShort = (l: string) => COURSE_LEVELS.find((x) => x.value === l)?.short ?? "";
  const semShort = (s: string) => (s === "full_year" ? "" : SEMESTERS.find((x) => x.value === s)?.label ?? "");
  const hasInProgress = t.courses.some((c) => evaluateCourse(c, p).reason === "in_progress");

  const style = {
    "--accent": t.appearance.accent || tpl.defaultAccent,
    "--fs": (t.appearance.fontScale || 1) * (tpl.baseSize / 10),
    "--hf": FONT_STACKS[tpl.headingFont],
    "--bf": FONT_STACKS[tpl.bodyFont],
    fontFamily: FONT_STACKS[tpl.bodyFont],
  } as CSSProperties;

  const kv: [string, string | undefined][] = [
    ["Student", t.student.fullName || "Student name"],
    ["Graduation", t.student.graduationYear ? `Class of ${t.student.graduationYear}` : undefined],
    ["School type", schoolType],
  ];
  if (v.studentId && t.student.studentId) kv.push(["Student ID", t.student.studentId]);
  if (v.dateOfBirth && t.student.dateOfBirth) kv.push(["Date of birth", t.student.dateOfBirth]);
  if (v.studentAddress && t.student.address) kv.push(["Address", t.student.address]);
  if (v.studentContact && t.student.email) kv.push(["Email", t.student.email]);
  if (v.studentContact && t.student.phone) kv.push(["Phone", t.student.phone]);
  if (t.school.ceebCode) kv.push(["CEEB code", t.school.ceebCode]);
  if (t.school.administratorName) kv.push([t.school.administratorTitle || "Administrator", t.school.administratorName]);

  const schoolContact = [t.school.address, t.school.phone, t.school.email].filter(Boolean).join("  ·  ");

  return (
    <div className={`sfd s-${tpl.sectionStyle} case-${tpl.nameCase}`} style={style} data-template={tpl.id}>
      <header className={`hdr ${tpl.headerAlign === "center" ? "center" : ""} rule-${tpl.headerRule}`}>
        {v.logo && t.logoDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="logo" src={t.logoDataUrl} alt="" />
        ) : null}
        <div style={{ flex: 1 }}>
          <div className="sub">
            {t.status === "draft" ? <span className="badge-draft" style={{ marginRight: 6 }}>Draft</span> : null}
            Academic Transcript
          </div>
          <h1 className="name" style={{ marginTop: 3 }}>
            {t.school.name || "School name"}
          </h1>
          {v.schoolContact && schoolContact ? <div className="meta" style={{ marginTop: 3 }}>{schoolContact}</div> : null}
        </div>
      </header>

      <div className="kv avoid">
        {kv.map(([k, val]) =>
          val ? (
            <div key={k}>
              <span className="k">{k}</span>
              <span className="v">{val}</span>
            </div>
          ) : null,
        )}
      </div>

      <div className="sum avoid tnum">
        <div>
          <div className="k">Cumulative GPA (weighted)</div>
          <div className="v">{formatGpa(overall.weighted, p.precision)}</div>
        </div>
        <div>
          <div className="k">Cumulative GPA (unweighted)</div>
          <div className="v">{formatGpa(overall.unweighted, p.precision)}</div>
        </div>
        <div>
          <div className="k">Credits earned</div>
          <div className="v">{formatCredits(overall.creditsEarned)}</div>
        </div>
        <div>
          <div className="k">Credits attempted</div>
          <div className="v">{formatCredits(overall.creditsAttempted)}</div>
        </div>
      </div>

      <h2 className="sh">Course record</h2>
      <div className="terms">
        {termRows.map((row) => {
          const courses = t.courses.filter((c) => c.termId === row.term.id);
          return (
            <section key={row.term.id} className="term avoid">
              <h3>
                <span>{row.term.label}</span>
                <span>{row.term.schoolYear}</span>
              </h3>
              <table className="tnum">
                <thead>
                  <tr>
                    <th>Course</th>
                    {v.courseLevelColumn ? <th className="c">Level</th> : null}
                    <th className="c">Grade</th>
                    <th className="r">Credit</th>
                  </tr>
                </thead>
                <tbody>
                  {courses.length === 0 ? (
                    <tr>
                      <td className="note" colSpan={v.courseLevelColumn ? 4 : 3}>
                        No courses recorded
                      </td>
                    </tr>
                  ) : (
                    courses.map((c) => {
                      const ev = evaluateCourse(c, p);
                      const grade = ev.reason === "in_progress" ? "IP" : c.grade || "—";
                      const sem = semShort(c.semester);
                      return (
                        <tr key={c.id}>
                          <td>
                            {c.name || "Untitled course"}
                            {sem ? <span className="note"> ({sem})</span> : null}
                            {c.institution ? <div className="note">{c.institution}</div> : null}
                          </td>
                          {v.courseLevelColumn ? <td className="c lvl">{levelShort(c.level)}</td> : null}
                          <td className="c">{grade}</td>
                          <td className="r">{formatCredits(ev.reason === "in_progress" ? c.creditsAttempted : c.creditsEarned)}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              {v.annualGpa && courses.length > 0 ? (
                <div className="foot tnum">
                  <span>
                    GPA {formatGpa(row.weighted, p.precision)} W · {formatGpa(row.unweighted, p.precision)} UW
                  </span>
                  <span>Credits {formatCredits(row.creditsEarned)}</span>
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
      {hasInProgress ? (
        <p className="note" style={{ marginTop: 5 }}>
          IP = in progress. Credits shown for in-progress courses are credits attempted and are not yet earned.
        </p>
      ) : null}

      {(v.testScores && t.testScores.length > 0) || (v.honors && t.honors.length > 0) ? (
        <div className="cols2" style={{ marginTop: 4 }}>
          {v.testScores && t.testScores.length > 0 ? (
            <div className="avoid">
              <h2 className="sh">Standardized tests</h2>
              <table className="tnum">
                <tbody>
                  {t.testScores.map((s) => (
                    <tr key={s.id}>
                      <td>
                        {s.name}
                        {s.detail ? <div className="note">{s.detail}</div> : null}
                      </td>
                      <td className="r" style={{ fontWeight: 600 }}>
                        {s.score}
                      </td>
                      <td className="r note nowrap">{formatMonth(s.date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {v.honors && t.honors.length > 0 ? (
            <div className="avoid">
              <h2 className="sh">Academic honors</h2>
              <table>
                <tbody>
                  {t.honors.map((h) => (
                    <tr key={h.id}>
                      <td>{h.title}</td>
                      <td className="r note">{h.year}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}

      {v.requirements && progress.items.length > 0 ? (
        // Long requirement tables may split across pages (rows never do; the header repeats).
        <div>
          <h2 className="sh">Graduation requirements</h2>
          <table className="tnum">
            <thead>
              <tr>
                <th>Subject</th>
                <th className="r">Required</th>
                <th className="r">Earned</th>
                <th className="r">Remaining</th>
              </tr>
            </thead>
            <tbody>
              {progress.items.map((i) => (
                <tr key={i.requirement.id}>
                  <td>{i.requirement.subject}</td>
                  <td className="r">{formatCredits(i.requirement.required)}</td>
                  <td className="r">{formatCredits(i.earned)}</td>
                  <td className="r">{i.remaining > 0 ? formatCredits(i.remaining) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {v.gradingScale ? (
        <div className="avoid">
          <h2 className="sh">Grading scale and GPA policy</h2>
          <div className="scale tnum">
            {p.scale.map((e) => (
              <div key={e.letter}>
                <b>{e.letter}</b> {e.minPercent}+ · {e.points.toFixed(1)}
              </div>
            ))}
          </div>
          <p className="note" style={{ marginTop: 4 }}>
            Weighted GPA adds{" "}
            {COURSE_LEVELS.filter((l) => p.weights[l.value] > 0)
              .map((l) => `${l.short || l.label} +${p.weights[l.value]}`)
              .join(", ") || "no additional points"}
            {p.weightedCap !== null ? `, capped at ${p.weightedCap.toFixed(1)}` : ""}. GPA is credit-weighted. Pass/fail and
            withdrawn courses are excluded from GPA
            {p.incompleteHandling === "exclude" ? "; incompletes are excluded" : "; incompletes count as 0.0"}
            {p.includeInProgress ? "; in-progress grades are included" : "; in-progress courses are excluded"}.
          </p>
        </div>
      ) : null}

      {v.signature && t.signatureLines.length > 0 ? (
        <div className="avoid">
          {t.signatureLines.map((s) => (
            <div className="sig" key={s.id}>
              <div>
                <div className="line" />
                <div className="lbl">{s.label}</div>
              </div>
              <div>
                <div className="line" />
                <div className="lbl">Date</div>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <footer className="foot-note">
        <span>{issuer.footnote}</span>
        {generatedOn ? <span className="nowrap">Prepared {generatedOn}</span> : null}
      </footer>
    </div>
  );
}
