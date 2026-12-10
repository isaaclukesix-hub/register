/**
 * Turns a student's own description of their activities into draft activity
 * records for them to confirm. Only facts stated in the text are extracted; no
 * sensitive attributes (race, religion, income, disability, etc.) are inferred.
 * The deterministic extractor always runs; the AI route can refine it, and its
 * output is validated with the same schema.
 */
import { z } from "zod";
import { activitySchema, type Activity } from "@/lib/scholarships/schema";

export const extractionSchema = z.object({
  activities: z.array(activitySchema.omit({ id: true })).max(20),
  majors: z.array(z.string().max(80)).max(8),
  followUps: z.array(z.string().max(200)).max(4),
});
export type Extraction = z.infer<typeof extractionSchema>;

const NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

const CATEGORY_RULES: [RegExp, Activity["category"]][] = [
  [/\b(debate|speech|forensics|model un|mock trial)\b/i, "debate"],
  [/\b(robot|engineering)\b/i, "robotics"],
  [/\b(research|science fair|lab)\b/i, "stem_research"],
  [/\b(tutor|mentor)/i, "tutoring"],
  [/\b(volunteer|community service|food bank|nonprofit|charity)/i, "community_service"],
  [/\b(started|founded|launched|created)\b.*\b(club|business|company|nonprofit|organization|initiative)\b|\b(business|startup|entrepreneur)/i, "entrepreneurship"],
  [/\b(investment|finance|stock) club\b/i, "entrepreneurship"],
  [/\b(tennis|soccer|basketball|football|swim|track|cross country|baseball|softball|volleyball|golf|lacrosse|wrestling|hockey|sport)/i, "athletics"],
  [/\b(piano|violin|guitar|band|orchestra|choir|sing|music)/i, "music"],
  [/\b(paint|draw|art|photograph|film|design)/i, "arts"],
  [/\b(newspaper|journalism|yearbook|blog|writ)/i, "journalism"],
  [/\b(student council|student government|class president)/i, "student_government"],
  [/\b(job|work(ed)? (at|as)|part[- ]time|employed|cashier|lifeguard)/i, "work"],
  [/\b(church|youth group|ministry|mosque|synagogue|temple)\b/i, "faith"],
  [/\b(climate|environment|recycling|conservation)/i, "environment"],
  [/\b(hospital|clinic|health|medical|emt)\b/i, "health"],
];

const LEAD_IN = /^(and |also |then |plus )?(i('ve| have| am|'m)?\s+|we\s+)?(been\s+)?(also\s+)?(competed in|compete in|started|founded|created|launched|joined|played|play|run|ran|led|lead|do|did|am in|was in|work(ed)? (at|as|on)|volunteer(ed)?)\s+(an?\s+|the\s+|my\s+|on\s+the\s+)?/i;

function titleCase(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function extractActivities(text: string): Extraction {
  const clauses = text
    .replace(/\s+/g, " ")
    .split(/[.;\n]|,(?![^()]*\))|\band\b(?= (?:i |i've|started|founded|volunteer|played|play|work|competed|joined|ran|led|tutor))/i)
    .map((c) => c.trim())
    .filter((c) => c.length > 2);

  const activities: Extraction["activities"] = [];
  for (const clause of clauses) {
    const rule = CATEGORY_RULES.find(([re]) => re.test(clause));
    if (!rule) continue;
    const category = rule[1];
    const yearsMatch = clause.match(/(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+years?/i);
    const years = yearsMatch ? (NUMBERS[yearsMatch[1].toLowerCase()] ?? Number(yearsMatch[1])) : undefined;
    const founded = /\b(started|founded|launched|created)\b/i.test(clause);
    const leadership = founded || /\b(president|captain|lead(er)?|chair|director|head|editor[- ]in[- ]chief)\b/i.test(clause);
    const isService = /\bvolunteer/i.test(clause);
    let name = clause.replace(/\bfor (about |over |nearly )?(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+years?\b/i, "").replace(LEAD_IN, "").trim();
    name = name.replace(/[,\s]+$/, "");
    if (isService) name = `Volunteering ${name.replace(/^(with|at|for)\b/i, (m) => m.toLowerCase())}`.replace(/\s+/g, " ");
    if (!name) continue;
    const award = clause.match(/\b(won|placed|received|earned|awarded)\b(.*)/i);
    activities.push({
      category,
      name: titleCase(name).slice(0, 120),
      years: Number.isFinite(years) ? years : undefined,
      founded: founded || undefined,
      leadership: leadership || undefined,
      awards: award ? [titleCase(`${award[1]}${award[2]}`.trim()).slice(0, 160)] : undefined,
    });
  }
  return { activities, majors: [], followUps: [] };
}

/** Merges confirmed extractions into existing activities without duplicating by name. */
export function mergeActivities(existing: Activity[], incoming: Extraction["activities"], makeId: () => string): Activity[] {
  const out = [...existing];
  for (const a of incoming) {
    const dupe = out.find((x) => x.name.toLowerCase() === a.name.toLowerCase());
    if (dupe) Object.assign(dupe, { ...a, ...dupe, years: dupe.years ?? a.years });
    else {
      // Replace the placeholder created by the category picker, if any.
      const placeholder = out.findIndex((x) => x.category === a.category && x.id === `act-${a.category}`);
      if (placeholder >= 0) out.splice(placeholder, 1);
      out.push({ ...a, id: makeId() });
    }
  }
  return out;
}
