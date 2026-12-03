/**
 * Stylesheet shared by the live preview and the PDF renderer.
 * All rules are scoped to `.sfd` so the document never inherits app styles.
 * Sizes use pt so on-screen previews and US Letter PDFs agree.
 */
export const DOCUMENT_CSS = `
.sfd{--accent:#1E3A8A;--fs:1;--lh:1.35;color:#111;background:#fff;font-size:calc(10pt*var(--fs));line-height:var(--lh);
  -webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;font-variant-numeric:lining-nums;box-sizing:border-box;}
.sfd *,.sfd *::before,.sfd *::after{box-sizing:border-box;margin:0;padding:0}
.sfd h1,.sfd h2,.sfd h3{font-family:var(--hf);font-weight:600;color:#0B1220}
.sfd .muted{color:#4B5563}
.sfd .acc{color:var(--accent)}
.sfd .nowrap{white-space:nowrap}
.sfd .tnum{font-variant-numeric:tabular-nums lining-nums}
.sfd .avoid{break-inside:avoid;page-break-inside:avoid}

/* header */
.sfd .hdr{display:flex;gap:14pt;align-items:center;padding-bottom:9pt;margin-bottom:11pt}
.sfd .hdr.center{flex-direction:column;text-align:center;gap:5pt}
.sfd .hdr .logo{width:44pt;height:44pt;object-fit:contain}
.sfd .hdr .name{font-size:calc(19pt*var(--fs));letter-spacing:.01em;line-height:1.1}
.sfd .hdr .sub{font-size:calc(8.5pt*var(--fs));letter-spacing:.14em;text-transform:uppercase;color:var(--accent);font-family:var(--bf);font-weight:600}
.sfd .hdr .meta{font-size:calc(8.5pt*var(--fs));color:#4B5563}
.sfd .rule-thin{border-bottom:.75pt solid #9CA3AF}
.sfd .rule-double{border-bottom:2.25pt double #374151}
.sfd .rule-accent{border-bottom:2pt solid var(--accent)}
.sfd .case-upper .name{text-transform:uppercase;letter-spacing:.06em}
.sfd .case-small-caps .name{font-variant:small-caps;letter-spacing:.04em}
.sfd .badge-draft{display:inline-block;border:.75pt solid #9CA3AF;color:#4B5563;border-radius:2pt;padding:0 4pt;font-size:calc(7pt*var(--fs));letter-spacing:.12em;text-transform:uppercase;font-family:var(--bf)}

/* section headings */
.sfd .sh{font-size:calc(9pt*var(--fs));margin:12pt 0 6pt;color:#0B1220;break-after:avoid;page-break-after:avoid}
.sfd.s-rule .sh{display:flex;align-items:center;gap:8pt;text-transform:uppercase;letter-spacing:.14em;font-size:calc(8.5pt*var(--fs))}
.sfd.s-rule .sh::after{content:"";flex:1;border-bottom:.75pt solid #9CA3AF}
.sfd.s-caps .sh{text-transform:uppercase;letter-spacing:.16em;color:var(--accent);font-family:var(--bf);font-weight:700;font-size:calc(8pt*var(--fs));border-bottom:.75pt solid #D1D5DB;padding-bottom:3pt}
.sfd.s-band .sh{background:var(--accent);color:#fff;padding:3pt 6pt;text-transform:uppercase;letter-spacing:.14em;font-family:var(--bf);font-weight:600;font-size:calc(8pt*var(--fs))}
.sfd.s-underline .sh{font-size:calc(11pt*var(--fs));border-bottom:1pt solid var(--accent);padding-bottom:2pt;font-weight:600}
.sfd.s-plain .sh{font-size:calc(11pt*var(--fs));font-weight:700;font-family:var(--bf);border-bottom:.75pt solid #111;padding-bottom:2pt}

/* key/value grid */
.sfd .kv{display:grid;grid-template-columns:repeat(3,1fr);gap:4pt 14pt;font-size:calc(8.5pt*var(--fs))}
.sfd .kv .k{display:block;font-size:calc(6.5pt*var(--fs));text-transform:uppercase;letter-spacing:.12em;color:#6B7280;font-family:var(--bf)}
.sfd .kv .v{display:block;color:#111}

/* summary strip */
.sfd .sum{display:grid;grid-template-columns:repeat(4,1fr);border:.75pt solid #D1D5DB;margin:10pt 0 2pt}
.sfd .sum>div{padding:5pt 8pt;border-right:.75pt solid #D1D5DB}
.sfd .sum>div:last-child{border-right:0}
.sfd .sum .k{font-size:calc(6.5pt*var(--fs));text-transform:uppercase;letter-spacing:.12em;color:#6B7280;font-family:var(--bf)}
.sfd .sum .v{font-size:calc(12pt*var(--fs));font-weight:600;color:var(--accent);font-family:var(--hf)}

/* transcript terms */
.sfd .terms{display:grid;grid-template-columns:1fr 1fr;gap:10pt 14pt}
.sfd .terms.one{grid-template-columns:1fr}
.sfd .term h3{font-size:calc(8.5pt*var(--fs));display:flex;justify-content:space-between;border-bottom:.75pt solid #6B7280;padding-bottom:2pt;margin-bottom:2pt;font-family:var(--bf);font-weight:700;text-transform:uppercase;letter-spacing:.06em}
.sfd .term h3 span:last-child{font-weight:400;color:#4B5563;letter-spacing:0;text-transform:none}
.sfd table{width:100%;border-collapse:collapse;font-size:calc(8pt*var(--fs))}
.sfd th{font-family:var(--bf);font-weight:600;text-align:left;font-size:calc(6.5pt*var(--fs));text-transform:uppercase;letter-spacing:.1em;color:#6B7280;padding:2pt 3pt 2pt 0}
.sfd td{padding:1.6pt 3pt 1.6pt 0;vertical-align:top}
.sfd td.r,.sfd th.r{text-align:right;padding-right:0}
.sfd td.c,.sfd th.c{text-align:center}
.sfd tr{break-inside:avoid;page-break-inside:avoid}
.sfd .term .foot{display:flex;justify-content:space-between;border-top:.75pt solid #D1D5DB;margin-top:2pt;padding-top:2pt;font-size:calc(7.5pt*var(--fs));color:#374151}
.sfd .note{font-size:calc(7pt*var(--fs));color:#6B7280}
.sfd .lvl{font-size:calc(6.5pt*var(--fs));font-weight:600;color:var(--accent);letter-spacing:.04em}
.sfd .cols2{display:grid;grid-template-columns:1fr 1fr;gap:6pt 14pt}
.sfd .scale{display:grid;grid-template-columns:repeat(7,1fr);gap:1pt 6pt;font-size:calc(7pt*var(--fs))}
.sfd .sig{display:grid;grid-template-columns:2fr 1fr;gap:6pt 18pt;margin-top:22pt}
.sfd .sig .line{border-bottom:.75pt solid #111;height:18pt}
.sfd .sig .lbl{font-size:calc(7pt*var(--fs));color:#4B5563;margin-top:2pt}
.sfd .foot-note{margin-top:14pt;padding-top:5pt;border-top:.75pt solid #E5E7EB;font-size:calc(7pt*var(--fs));color:#6B7280;display:flex;justify-content:space-between;gap:12pt}

/* resume */
.sfd .contact{font-size:calc(8.5pt*var(--fs));color:#374151;display:flex;flex-wrap:wrap;gap:2pt 0}
.sfd .hdr.center .contact{justify-content:center}
.sfd .contact span+span::before{content:"\\00B7";margin:0 6pt;color:#9CA3AF}
.sfd .entry{margin-bottom:6.5pt}
.sfd .entry .top{display:flex;justify-content:space-between;gap:10pt;align-items:baseline}
.sfd .entry .t{font-weight:600;color:#0B1220}
.sfd .entry .o{font-style:italic;color:#374151}
.sfd .entry .d{font-size:calc(8.5pt*var(--fs));color:#4B5563;white-space:nowrap}
.sfd .entry .dt{font-size:calc(8.5pt*var(--fs));color:#4B5563}
.sfd ul{margin:2pt 0 0 12pt}
.sfd li{margin:1pt 0;padding-left:1pt}
.sfd li::marker{color:#6B7280}
.sfd p.text{margin-bottom:2pt}
.sfd .inline-list{line-height:1.5}
.sfd.ats .entry .o{font-style:normal}
.sfd.ats .sh,.sfd.ats .name,.sfd.ats .k,.sfd.ats th{letter-spacing:0 !important}
`;

/** @font-face rules for document fonts, using public URLs (preview) or data URLs (PDF). */
export const DOCUMENT_FONT_FILES: { family: string; file: string; weight: number; style: "normal" | "italic" }[] = [
  { family: "SF EB Garamond", file: "eb-garamond-latin-400-normal.woff2", weight: 400, style: "normal" },
  { family: "SF EB Garamond", file: "eb-garamond-latin-400-italic.woff2", weight: 400, style: "italic" },
  { family: "SF EB Garamond", file: "eb-garamond-latin-500-normal.woff2", weight: 500, style: "normal" },
  { family: "SF EB Garamond", file: "eb-garamond-latin-600-normal.woff2", weight: 600, style: "normal" },
  { family: "SF EB Garamond", file: "eb-garamond-latin-600-normal.woff2", weight: 700, style: "normal" },
  { family: "SF Source Serif", file: "source-serif-4-latin-400-normal.woff2", weight: 400, style: "normal" },
  { family: "SF Source Serif", file: "source-serif-4-latin-400-italic.woff2", weight: 400, style: "italic" },
  { family: "SF Source Serif", file: "source-serif-4-latin-600-normal.woff2", weight: 600, style: "normal" },
  { family: "SF Source Serif", file: "source-serif-4-latin-700-normal.woff2", weight: 700, style: "normal" },
  { family: "SF Inter", file: "inter-latin-400-normal.woff2", weight: 400, style: "normal" },
  { family: "SF Inter", file: "inter-latin-500-normal.woff2", weight: 500, style: "normal" },
  { family: "SF Inter", file: "inter-latin-600-normal.woff2", weight: 600, style: "normal" },
  { family: "SF Inter", file: "inter-latin-700-normal.woff2", weight: 700, style: "normal" },
];

export function fontFaceCss(resolve: (file: string) => string): string {
  return DOCUMENT_FONT_FILES.map(
    (f) =>
      `@font-face{font-family:'${f.family}';src:url(${resolve(f.file)}) format('woff2');font-weight:${f.weight};font-style:${f.style};font-display:block}`,
  ).join("\n");
}
