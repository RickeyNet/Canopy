/**
 * Custom degrees: any school's program, built from a pasted course list (code, title, credits on each line), saved as
 * a degree pack in `AppData.customDegrees`. It then works like a bundled program.
 */
import { listDegrees } from "./packs/degrees";
import { validatePack } from "./packs";
import type { AppData, Day, DegreeCourse, DegreePack } from "./types";

export interface DegreeDraft {
  school: string;
  /** The program's name ("B.S. Computer Science"). */
  name: string;
  /** The school's program code; optional. */
  programCode: string;
  /** One course per line: code, title, credits (separated by tabs, or by commas). */
  courses: string;
}

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * Courses from pasted lines. A line with a tab splits on tabs, else on commas; the first part is the code, the last the
 * credits, and everything between the title (so a title may hold commas: "Health, Fitness, and Wellness").
 * Blank lines are skipped; each unreadable line is reported with its number.
 */
export function parseDegreeCourses(text: string): { courses: DegreeCourse[]; errors: string[] } {
  const courses: DegreeCourse[] = [];
  const errors: string[] = [];
  text.split(/\r\n|\r|\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const parts = (line.includes("\t") ? line.split("\t") : line.split(",")).map(tidy);
    const label = `Line ${i + 1}`;
    if (parts.length < 3) return void errors.push(`${label}: write the code, the title and the credits, separated by commas or tabs`);
    const code = parts[0];
    const credits = Number(parts[parts.length - 1]);
    const title = tidy(parts.slice(1, -1).filter(Boolean).join(", "));
    if (!code) errors.push(`${label}: the course code is missing`);
    else if (!title) errors.push(`${label}: the course title is missing`);
    else if (!(Number.isFinite(credits) && credits > 0 && credits <= 30)) errors.push(`${label}: the credits must be a number from 0.5 to 30`);
    else if (courses.some((c) => c.code.toLowerCase() === code.toLowerCase())) errors.push(`${label}: course ${code} is listed twice`);
    else courses.push({ code, title, cus: credits });
  });
  return { courses, errors };
}

/** An unused id for a custom degree named after its school and program. */
export function freeDegreeId(data: AppData, school: string, name: string): string {
  const slug = `${school} ${name}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  const base = slug ? `custom-degree-${slug}` : "custom-degree";
  const taken = new Set([...listDegrees(data.customDegrees).map((p) => p.id), ...data.degrees.map((t) => t.packId)]);
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

export type DegreeBuild = { pack: DegreePack; errors?: undefined } | { pack?: undefined; errors: string[] };

/** The degree pack for a filled-in form, or every problem with it. */
export function buildCustomDegree(data: AppData, draft: DegreeDraft, today: Day): DegreeBuild {
  const errors: string[] = [];
  const school = tidy(draft.school);
  const name = tidy(draft.name);
  if (!school) errors.push("Name the school.");
  if (!name) errors.push("Name the degree program.");
  const { courses, errors: lineErrors } = parseDegreeCourses(draft.courses);
  errors.push(...lineErrors);
  if (!courses.length && !lineErrors.length) errors.push("Paste at least one course: code, title, credits.");
  if (errors.length) return { errors };
  const totalCUs = Math.round(courses.reduce((s, c) => s + c.cus, 0) * 100) / 100;
  const pack: DegreePack = {
    kind: "degree", id: freeDegreeId(data, school, name), school, name, programCode: tidy(draft.programCode) || "Custom",
    catalogVersion: "Custom", totalCUs, officialUrl: "", retrieved: today, courses,
  };
  const problems = validatePack(pack);
  return problems.length ? { errors: problems } : { pack };
}
