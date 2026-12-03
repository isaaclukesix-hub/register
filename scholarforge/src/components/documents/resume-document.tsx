import type { CSSProperties } from "react";
import type { Resume } from "@/types";
import { RESUME_SECTION_TYPES } from "@/types";
import { FONT_STACKS, getTemplate } from "@/lib/documents/templates";
import { dateRange } from "@/lib/utils";

/** Pure, server-renderable résumé used by previews and the PDF service. */
export function ResumeDocument({ resume }: { resume: Resume }) {
  const r = resume;
  const tpl = getTemplate(r.appearance.templateId);
  const ap = r.appearance;
  const bodyFont = ap.fontFamily === "sans" ? FONT_STACKS.inter : FONT_STACKS[tpl.bodyFont === "inter" ? "source-serif" : tpl.bodyFont];
  const headingFont = ap.fontFamily === "sans" && tpl.headingFont !== "inter" && tpl.atsFriendly ? FONT_STACKS.inter : FONT_STACKS[tpl.headingFont];
  const fit = ap.onePage ? ap.fitScale ?? 1 : 1;

  const style = {
    "--accent": ap.accent || tpl.defaultAccent,
    "--fs": (ap.fontScale || 1) * (tpl.baseSize / 10) * fit,
    "--lh": ap.lineHeight || 1.35,
    "--hf": headingFont,
    "--bf": bodyFont,
    fontFamily: bodyFont,
  } as CSSProperties;

  const c = r.contact;
  const cv = r.contactVisibility;
  const contact = [
    cv.email ? c.email : undefined,
    cv.phone ? c.phone : undefined,
    cv.location ? c.location : undefined,
    cv.website ? c.website : undefined,
    cv.linkedin ? c.linkedin : undefined,
  ].filter((x): x is string => Boolean(x && x.trim()));

  return (
    <div className={`sfd s-${tpl.sectionStyle} case-${tpl.nameCase} ${tpl.atsFriendly ? "ats" : ""}`} style={style} data-template={tpl.id}>
      <header className={`hdr ${tpl.headerAlign === "center" ? "center" : ""} rule-${tpl.headerRule}`} style={{ marginBottom: 6 }}>
        <div style={{ flex: 1 }}>
          <h1 className="name">{c.fullName || "Your Name"}</h1>
          {contact.length ? (
            <div className="contact" style={{ marginTop: 4 }}>
              {contact.map((x) => (
                <span key={x}>{x}</span>
              ))}
            </div>
          ) : null}
        </div>
      </header>

      {r.sections
        .filter((s) => s.visible)
        .map((s) => {
          const def = RESUME_SECTION_TYPES.find((d) => d.value === s.type);
          if (def?.kind === "text") {
            if (!s.text?.trim()) return null;
            return (
              <section key={s.id}>
                <h2 className="sh">{s.title}</h2>
                <p className="text">{s.text}</p>
              </section>
            );
          }
          if (s.entries.length === 0) return null;
          if (def?.kind === "list") {
            return (
              <section key={s.id} className="avoid">
                <h2 className="sh">{s.title}</h2>
                <p className="inline-list">
                  {s.entries
                    .map((e) => (e.detail ? `${e.title} (${e.detail})` : e.title))
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </section>
            );
          }
          return (
            <section key={s.id}>
              <h2 className="sh">{s.title}</h2>
              {s.entries.map((e) => {
                const dates = dateRange(e.startDate, e.endDate, e.current);
                const bullets = e.bullets.filter((b) => b.trim());
                return (
                  <div className="entry avoid" key={e.id}>
                    <div className="top">
                      <div>
                        <span className="t">{e.title || "Untitled"}</span>
                        {e.organization ? (
                          <>
                            <span className="muted">{tpl.atsFriendly ? ", " : " · "}</span>
                            <span className="o">{e.organization}</span>
                          </>
                        ) : null}
                        {e.location ? <span className="muted">, {e.location}</span> : null}
                      </div>
                      {dates ? <span className="d">{dates}</span> : null}
                    </div>
                    {e.detail ? <div className="dt">{e.detail}</div> : null}
                    {bullets.length ? (
                      <ul>
                        {bullets.map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                );
              })}
            </section>
          );
        })}
    </div>
  );
}
