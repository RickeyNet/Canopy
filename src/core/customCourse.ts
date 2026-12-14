/** Custom courses: the user's own chapter list, pasted one per line, saved as a course pack in `customPacks`. */
import { findPack, isBundledPack, listPacks, validatePack } from "./packs";
import { isCoursePack, type AppData, type CoursePack, type CoursePlatform, type Day, type Pack } from "./types";

export interface CourseDraft {
  name: string;
  platform: CoursePlatform;
  /** Skills ticked from `SKILLS`. */
  skills: string[];
  /** Skills typed by hand, separated by commas. */
  otherSkills: string;
  /** The pasted list, one chapter per line. */
  chapters: string;
}

/** A course pack's address must be https on these platforms, so a custom course points at the platform itself. */
const PLATFORM_HOME: Record<CoursePlatform, string> = {
  "boot.dev": "https://www.boot.dev", freeCodeCamp: "https://www.freecodecamp.org", Mimo: "",
  "CBT Nuggets": "https://www.cbtnuggets.com", Custom: "",
};

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
/** Chapters are the same one when their names match, capitals and spacing aside. */
const nameKey = (s: string) => tidy(s).toLowerCase();

/** Blank lines are dropped; `duplicates` names each repeated chapter once, as it was first written. */
export function parseChapters(text: string): { chapters: string[]; duplicates: string[] } {
  const chapters: string[] = [];
  const seen = new Map<string, string>();
  const duplicates = new Set<string>();
  for (const line of text.split(/\r\n|\r|\n/)) {
    const name = tidy(line);
    if (!name) continue;
    const first = seen.get(nameKey(name));
    if (first !== undefined) duplicates.add(first);
    else {
      seen.set(nameKey(name), name);
      chapters.push(name);
    }
  }
  return { chapters, duplicates: [...duplicates] };
}

const SKILL_RE = /^[a-z0-9][a-z0-9+#.-]*$/;

/** Ticked and typed skills as tags: lower case, spaces as dashes, each once. */
export function parseSkills(picked: string[], other: string): { skills: string[]; invalid: string[] } {
  const all = [...picked, ...other.split(",")].map((s) => tidy(s).toLowerCase().replace(/ /g, "-")).filter(Boolean);
  const unique = [...new Set(all)];
  return { skills: unique.filter((s) => SKILL_RE.test(s)), invalid: unique.filter((s) => !SKILL_RE.test(s)) };
}

/** A custom course this form can edit: one part, since a pasted list has none. */
export const isEditableCourse = (p: Pack): p is CoursePack => isCoursePack(p) && !isBundledPack(p.id) && p.domains.length === 1;

/** Every chapter id the pack has or the saved data still points at: a new chapter must not take one. */
function usedIds(data: AppData, pack: CoursePack): Set<string> {
  const ids = new Set(pack.subtopics.map((s) => s.id));
  for (const t of data.tracks.filter((x) => x.packId === pack.id)) {
    for (const id of Object.keys(t.chaptersDone ?? {})) ids.add(id);
    for (const e of data.entries) if (e.trackId === t.id) e.subtopicIds.forEach((id) => ids.add(id));
    for (const s of data.focusSessions) if (s.trackId === t.id && s.subtopicId) ids.add(s.subtopicId);
    for (const s of data.sources) if (s.trackId === t.id) s.sections?.forEach((sec) => sec.subtopicIds.forEach((id) => ids.add(id)));
  }
  return ids;
}

function freeId(data: AppData, name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  const base = slug ? `custom-${slug}` : "custom-course";
  const taken = new Set([...listPacks(data.customPacks).map((p) => p.id), ...data.tracks.map((t) => t.packId)]);
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

export type CourseBuild = { pack: CoursePack; errors?: undefined } | { pack?: undefined; errors: string[] };

/**
 * The course pack for a filled-in form, or every problem with it. With `editing` (a custom course's id) the pack
 * keeps that id, and each chapter whose name is unchanged keeps its chapter id, so its tick and sessions stay.
 */
export function buildCustomCourse(data: AppData, draft: CourseDraft, today: Day, editing?: string): CourseBuild {
  const old = editing === undefined ? undefined : findPack(editing, data.customPacks);
  if (editing !== undefined && !(old && isEditableCourse(old))) return { errors: ["This course can't be edited."] };
  const before = old as CoursePack | undefined;

  const name = tidy(draft.name);
  const { chapters, duplicates } = parseChapters(draft.chapters);
  const { skills, invalid } = parseSkills(draft.skills, draft.otherSkills);
  const errors: string[] = [];
  if (!name) errors.push("Enter a course name.");
  if (invalid.length) errors.push(`A skill starts with a letter or number and may use + # . and -. Change: ${invalid.join(", ")}.`);
  else if (!skills.length) errors.push("Pick or type at least one skill.");
  if (!chapters.length) errors.push("Paste at least one chapter, one per line.");
  if (duplicates.length) errors.push(`Each chapter needs its own name. Listed more than once: ${duplicates.join(", ")}.`);
  if (errors.length) return { errors };

  const kept = new Map((before?.subtopics ?? []).map((s) => [nameKey(s.text), s]));
  const used = before ? usedIds(data, before) : new Set<string>();
  let n = Math.max(0, ...[...used].map((id) => Number(/\d+$/.exec(id)?.[0] ?? 0)));
  const freshId = () => {
    do n++; while (used.has(String(n)));
    return String(n);
  };
  const part = before?.domains[0];
  const domain = { id: part?.id ?? "1", name: part && part.name !== before!.name ? part.name : name, weight: 100 };
  const pack: CoursePack = {
    kind: "course",
    id: before?.id ?? freeId(data, name),
    name,
    platform: draft.platform,
    skills,
    ...(before?.paths ? { paths: before.paths } : {}),
    officialUrl: before && before.platform === draft.platform ? before.officialUrl : PLATFORM_HOME[draft.platform],
    retrieved: today,
    domains: [domain],
    subtopics: chapters.map((text) => {
      const was = kept.get(nameKey(text));
      return { id: was?.id ?? freshId(), domainId: domain.id, text, ...(was?.details ? { details: was.details } : {}) };
    }),
    ...(before?.suggestedSources ? { suggestedSources: before.suggestedSources } : {}),
  };
  const problems = validatePack(pack);
  return problems.length ? { errors: problems } : { pack };
}

/** How many ticked chapters are gone from the pasted list (removed or renamed), so lose their tick on saving. */
export function lostTicks(data: AppData, pack: CoursePack, chapters: string): number {
  const keep = new Set(parseChapters(chapters).chapters.map(nameKey));
  const ticked = data.tracks.find((t) => t.packId === pack.id)?.chaptersDone ?? {};
  return pack.subtopics.filter((s) => ticked[s.id] !== undefined && !keep.has(nameKey(s.text))).length;
}
