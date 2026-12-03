/**
 * Transcript import parsers. They only extract what is present in the source.
 * A value that cannot be found is left empty and flagged; nothing is guessed
 * or filled in. Every result is reviewed by the user before it is saved.
 */
import type { CourseLevel, Semester, TermKind } from "@/types";

export interface ImportedCourse {
  /** Row index or line number in the source, for traceability. */
  source: string;
  termKey: string;
  name: string;
  grade: string;
  credits: number | null;
  subject: string;
  level: CourseLevel;
  semester: Semester;
  institution?: string;
  warnings: string[];
}

export interface ImportedTerm {
  key: string;
  kind: TermKind;
  label: string;
  schoolYear: string;
}

export interface ImportResult {
  terms: ImportedTerm[];
  courses: ImportedCourse[];
  /** Lines or rows that looked relevant but could not be parsed. */
  skipped: string[];
  studentName?: string;
  schoolName?: string;
}

/* ------------------------------------------------------------------ */
/* shared helpers                                                      */
/* ------------------------------------------------------------------ */

const GRADE_RE = /^(A\+|A-|A|B\+|B-|B|C\+|C-|C|D\+|D-|D|F|P|NP|I|W|IP|\d{1,3}(?:\.\d+)?%?)$/i;

export function detectLevel(name: string, raw = ""): CourseLevel {
  const s = `${raw} ${name}`.toLowerCase();
  if (/\bap\b|advanced placement/.test(s)) return "ap";
  if (/\bib\b|international baccalaureate/.test(s)) return "ib";
  if (/dual|\bde\b|college credit|concurrent/.test(s)) return "dual_enrollment";
  if (/honors|\bhon\b|\(h\)|\bh\b/.test(s)) return "honors";
  if (/college prep|\bcp\b/.test(s)) return "college_prep";
  return "standard";
}

const SUBJECT_RULES: [RegExp, string][] = [
  [/english|literature|composition|writing|rhetoric|language arts/i, "English"],
  [/algebra|geometry|calculus|statistic|math|trigonometry|pre-?calc/i, "Mathematics"],
  [/biology|chemistry|physics|science|anatomy|environmental|earth/i, "Science"],
  [/history|government|economics|civics|geography|social|psychology|sociology/i, "Social Studies"],
  [/spanish|french|german|latin|chinese|mandarin|japanese|asl|language/i, "World Languages"],
  [/art|music|band|choir|orchestra|theater|theatre|drama|dance|photography/i, "Fine Arts"],
  [/physical education|\bp\.?e\.?\b|fitness|sports/i, "Physical Education"],
  [/health/i, "Health"],
  [/computer|programming|coding|software/i, "Computer Science"],
];

export function detectSubject(name: string): string {
  for (const [re, subject] of SUBJECT_RULES) if (re.test(name)) return subject;
  return "Elective";
}

/** Maps "9", "9th", "Grade 10", "Junior", "Summer 2024" etc. to a term. Returns null when unknown. */
export function detectTerm(raw: string): ImportedTerm | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  const year = /(\d{4})\s*[-–/]\s*(\d{2,4})/.exec(raw);
  const schoolYear = year ? `${year[1]}–${year[2].length === 2 ? year[1].slice(0, 2) + year[2] : year[2]}` : "";
  const table: [RegExp, TermKind, string][] = [
    [/\b(9|9th|ninth)\b|freshman/, "grade_9", "Ninth grade"],
    [/\b(10|10th|tenth)\b|sophomore/, "grade_10", "Tenth grade"],
    [/\b(11|11th|eleventh)\b|junior/, "grade_11", "Eleventh grade"],
    [/\b(12|12th|twelfth)\b|senior/, "grade_12", "Twelfth grade"],
    [/summer/, "summer", "Summer courses"],
    [/dual|college/, "dual_enrollment", "Dual enrollment"],
  ];
  for (const [re, kind, label] of table) {
    if (re.test(s.replace(/\d{4}\s*[-–/]\s*\d{2,4}/, ""))) return { key: `${kind}|${schoolYear}`, kind, label, schoolYear };
  }
  if (schoolYear) return { key: `other|${schoolYear}`, kind: "other", label: `School year ${schoolYear}`, schoolYear };
  return null;
}

function semesterOf(raw: string): Semester {
  const s = raw.toLowerCase();
  if (/fall|autumn/.test(s)) return "fall";
  if (/spring/.test(s)) return "spring";
  if (/summer/.test(s)) return "summer";
  if (/\b(s1|sem(ester)?\s*1|first)\b/.test(s)) return "semester_1";
  if (/\b(s2|sem(ester)?\s*2|second)\b/.test(s)) return "semester_2";
  return "full_year";
}

function toCredits(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const n = Number(String(raw).trim());
  return raw.trim() !== "" && Number.isFinite(n) && n >= 0 && n <= 10 ? n : null;
}

const UNASSIGNED: ImportedTerm = { key: "unassigned", kind: "other", label: "Unassigned courses", schoolYear: "" };

function finalize(courses: ImportedCourse[], terms: Map<string, ImportedTerm>, skipped: string[], extra: Partial<ImportResult> = {}): ImportResult {
  for (const c of courses) {
    if (!c.name) c.warnings.push("Course name missing");
    if (!c.grade) c.warnings.push("Grade missing");
    else if (!GRADE_RE.test(c.grade)) c.warnings.push("Grade not recognized by common scales");
    if (c.credits === null) c.warnings.push("Credits missing");
    if (c.termKey === UNASSIGNED.key) c.warnings.push("Year not detected");
  }
  const order: TermKind[] = ["grade_9", "grade_10", "grade_11", "grade_12", "summer", "dual_enrollment", "other"];
  const list = Array.from(terms.values()).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.schoolYear.localeCompare(b.schoolYear));
  return { terms: list, courses, skipped, ...extra };
}

/* ------------------------------------------------------------------ */
/* CSV                                                                 */
/* ------------------------------------------------------------------ */

/** RFC 4180-style CSV parsing with quoted fields. Also accepts tab-separated input. */
export function parseCsvRows(text: string): string[][] {
  const delim = !text.includes(",") && text.includes("\t") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const HEADER_ALIASES: Record<string, RegExp> = {
  name: /^(course( name| title)?|class( name)?|title|subject name)$/i,
  grade: /^(grade|final( grade)?|mark|letter( grade)?|score)$/i,
  credits: /^(credits?( earned)?|units?|credit hours?|cr\.?)$/i,
  attempted: /^credits? attempted$/i,
  term: /^(year|grade level|level year|school year|term|semester\/year|academic year|grade_level)$/i,
  subject: /^(subject|department|area|category)$/i,
  level: /^(level|type|course type|rigor|weight)$/i,
  semester: /^(semester|session|period)$/i,
  institution: /^(institution|school|provider|college)$/i,
};

export function parseTranscriptCsv(text: string): ImportResult {
  const rows = parseCsvRows(text);
  const skipped: string[] = [];
  const terms = new Map<string, ImportedTerm>();
  if (rows.length < 2) return finalize([], terms, rows.length ? ["The file has a header row but no course rows."] : ["The file is empty."]);

  const header = rows[0].map((h) => h.trim());
  const col: Partial<Record<keyof typeof HEADER_ALIASES, number>> = {};
  header.forEach((h, i) => {
    for (const [key, re] of Object.entries(HEADER_ALIASES)) {
      if (col[key as keyof typeof HEADER_ALIASES] === undefined && re.test(h)) {
        col[key as keyof typeof HEADER_ALIASES] = i;
        break;
      }
    }
  });
  if (col.name === undefined) {
    return finalize([], terms, [`No course name column found. Expected a header such as "Course". Found: ${header.join(", ")}`]);
  }

  const courses: ImportedCourse[] = [];
  rows.slice(1).forEach((r, idx) => {
    const get = (k: keyof typeof HEADER_ALIASES) => (col[k] === undefined ? undefined : (r[col[k]!] ?? "").trim());
    const name = get("name") ?? "";
    if (!name) {
      skipped.push(`Row ${idx + 2}: no course name`);
      return;
    }
    const termRaw = get("term") ?? "";
    const term = detectTerm(termRaw) ?? UNASSIGNED;
    terms.set(term.key, term);
    courses.push({
      source: `Row ${idx + 2}`,
      termKey: term.key,
      name,
      grade: (get("grade") ?? "").toUpperCase(),
      credits: toCredits(get("credits") ?? get("attempted")),
      subject: get("subject") || detectSubject(name),
      level: detectLevel(name, get("level") ?? ""),
      semester: semesterOf(get("semester") ?? termRaw),
      institution: get("institution") || undefined,
      warnings: [],
    });
  });
  return finalize(courses, terms, skipped);
}

/* ------------------------------------------------------------------ */
/* Plain text (extracted from a PDF)                                   */
/* ------------------------------------------------------------------ */

const GRADE_TOKEN = "(A\\+|A-|A|B\\+|B-|B|C\\+|C-|C|D\\+|D-|D|F|P|NP|IP|I|W|\\d{2,3}(?:\\.\\d)?)";
const CREDIT_TOKEN = "(\\d{1,2}(?:\\.\\d{1,2})?|\\.\\d{1,2})";
const LINE_GRADE_CREDIT = new RegExp(`^(.{3,}?)\\s+${GRADE_TOKEN}\\s+${CREDIT_TOKEN}$`, "i");
const LINE_CREDIT_GRADE = new RegExp(`^(.{3,}?)\\s+${CREDIT_TOKEN}\\s+${GRADE_TOKEN}$`, "i");
const LEVEL_PREFIX = /^(AP|IB|H|HON|DE|CP)\s+/i;

export function parseTranscriptText(text: string): ImportResult {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const terms = new Map<string, ImportedTerm>();
  const courses: ImportedCourse[] = [];
  const skipped: string[] = [];
  let current: ImportedTerm = UNASSIGNED;
  let studentName: string | undefined;

  lines.forEach((line, i) => {
    const nameMatch = /^(student( name)?|name)\s*[:\-]\s*(.+)$/i.exec(line);
    if (nameMatch && !studentName) {
      studentName = nameMatch[3].trim();
      return;
    }
    const isHeading = line.length < 48 && !/\d+\.\d/.test(line.replace(/\d{4}\s*[-–/]\s*\d{2,4}/, "")) && /(grade|freshman|sophomore|junior|senior|summer|year|\d{4}\s*[-–/]\s*\d{2,4})/i.test(line);
    if (isHeading) {
      const t = detectTerm(line);
      if (t) {
        current = t;
        return;
      }
    }
    // Ignore obvious header/summary rows.
    if (/^(course|class|subject)\b.*\b(grade|credit)/i.test(line) || /\b(gpa|total|cumulative)\b/i.test(line)) return;

    let m = LINE_GRADE_CREDIT.exec(line);
    let name: string, grade: string, credits: string;
    if (m) [, name, grade, credits] = m;
    else if ((m = LINE_CREDIT_GRADE.exec(line))) [, name, credits, grade] = m;
    else {
      if (/[a-z]{3,}/i.test(line) && /\b(A|B|C|D|F)[+-]?\b/.test(line)) skipped.push(`Line ${i + 1}: ${line}`);
      return;
    }
    // A trailing level column ("English 10  H  A  1.0") is a level, not part of the name.
    const levelCol = /\s+(H|HON|AP|IB|DE|CP)$/.exec(name.trim());
    if (levelCol) name = name.trim().slice(0, -levelCol[0].length);
    const prefix = LEVEL_PREFIX.exec(name);
    terms.set(current.key, current);
    courses.push({
      source: `Line ${i + 1}`,
      termKey: current.key,
      name: name.trim(),
      grade: grade.toUpperCase(),
      credits: toCredits(credits.startsWith(".") ? `0${credits}` : credits),
      subject: detectSubject(name),
      level: detectLevel(name, `${prefix?.[1] ?? ""} ${levelCol?.[1] ?? ""}`),
      semester: semesterOf(name),
      warnings: [],
    });
  });
  return finalize(courses, terms, skipped, { studentName });
}
