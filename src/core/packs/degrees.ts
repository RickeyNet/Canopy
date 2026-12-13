/**
 * Degree packs: bundled programs (built from the school's own documents by `tools/wgu-degrees.mjs`), lookups that
 * include the user's custom degrees, and the checks `validatePack` runs on a degree.
 */
import type { DegreePack } from "../types";
import bsaie from "./wgu-bsaie.json";
import bsaiio from "./wgu-bsaiio.json";
import bsaisec from "./wgu-bsaisec.json";
import bscne from "./wgu-bscne.json";
import bscneaws from "./wgu-bscneaws.json";
import bscnecis from "./wgu-bscnecis.json";
import bscneazr from "./wgu-bscneazr.json";
import bscs from "./wgu-bscs.json";
import mscsug from "./wgu-mscsug.json";
import bscsia from "./wgu-bscsia.json";
import bsda from "./wgu-bsda.json";
import bsit from "./wgu-bsit.json";
import msitug from "./wgu-msitug.json";
import bsswe from "./wgu-bsswe.json";
import mssweug from "./wgu-mssweug.json";
import mscsaiml from "./wgu-mscsaiml.json";
import mscscs from "./wgu-mscscs.json";
import mscshci from "./wgu-mscshci.json";
import mscsia from "./wgu-mscsia.json";
import msdads from "./wgu-msdads.json";
import msdade from "./wgu-msdade.json";
import msdadpe from "./wgu-msdadpe.json";
import msit from "./wgu-msit.json";
import msitpm from "./wgu-msitpm.json";
import mssweaie from "./wgu-mssweaie.json";
import msswedoe from "./wgu-msswedoe.json";
import mssweddd from "./wgu-mssweddd.json";

/**
 * Bundled degree programs: every WGU School of Technology program in the catalog (one pack per specialization or
 * track), in the catalog's order. Onboarding and Profile group them by school, then by `degreeLevel`.
 */
export const DEGREE_PACKS: DegreePack[] = [
  bsaie as DegreePack,
  bsaiio as DegreePack,
  bsaisec as DegreePack,
  bscne as DegreePack,
  bscneaws as DegreePack,
  bscnecis as DegreePack,
  bscneazr as DegreePack,
  bscs as DegreePack,
  mscsug as DegreePack,
  bscsia as DegreePack,
  bsda as DegreePack,
  bsit as DegreePack,
  msitug as DegreePack,
  bsswe as DegreePack,
  mssweug as DegreePack,
  mscsaiml as DegreePack,
  mscscs as DegreePack,
  mscshci as DegreePack,
  mscsia as DegreePack,
  msdads as DegreePack,
  msdade as DegreePack,
  msdadpe as DegreePack,
  msit as DegreePack,
  msitpm as DegreePack,
  mssweaie as DegreePack,
  msswedoe as DegreePack,
  mssweddd as DegreePack,
];

export const isBundledDegree = (id: string) => DEGREE_PACKS.some((p) => p.id === id);

/** Bundled programs, then `custom` (`AppData.customDegrees`). */
export function listDegrees(custom: DegreePack[] = []): DegreePack[] {
  return [...DEGREE_PACKS, ...custom];
}

export function findDegree(id: string, custom: DegreePack[] = []): DegreePack | undefined {
  return DEGREE_PACKS.find((p) => p.id === id) ?? custom.find((p) => p.id === id);
}

export type DegreeLevel = "Bachelor's" | "Master's" | "Other";
export const DEGREE_LEVELS: DegreeLevel[] = ["Bachelor's", "Master's", "Other"];

/** A program's level, read from its name ("Bachelor of Science, ...", "B.S. ...", "Master of ...", "MBA"). */
export function degreeLevel(p: Pick<DegreePack, "name">): DegreeLevel {
  const n = p.name.trim();
  const end = "(?=[\\s,.(]|$)";
  if (new RegExp(`^(bachelor|b\\.?\\s?[sa]\\.?${end}|bsc${end}|bsn${end})`, "i").test(n)) return "Bachelor's";
  if (new RegExp(`^(master|m\\.?\\s?[sa]\\.?${end}|msc${end}|mba${end}|m\\.?ed\\.?${end})`, "i").test(n)) return "Master's";
  return "Other";
}

/** Short school name for labels: "WGU" for Western Governors University, else the name. */
export const schoolLabel = (school: string) => (school === "Western Governors University" ? "WGU" : school);

/** True when every word of `query` is in the program's name, code, school or level (case ignored). "" matches all. */
export function degreeMatches(p: DegreePack, query: string): boolean {
  const hay = `${p.name} ${p.programCode} ${p.school} ${schoolLabel(p.school)} ${degreeLevel(p)}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

export interface DegreeGroup {
  school: string;
  level: DegreeLevel;
  programs: DegreePack[];
}

/**
 * Programs matching `query`, grouped by school (list order) and then level (Bachelor's, Master's, Other); empty groups
 * are left out and each group keeps list order. Onboarding and Profile list programs this way.
 */
export function groupDegrees(degrees: DegreePack[], query = ""): DegreeGroup[] {
  const found = degrees.filter((p) => degreeMatches(p, query));
  const out: DegreeGroup[] = [];
  for (const school of [...new Set(found.map((p) => p.school))]) {
    for (const level of DEGREE_LEVELS) {
      const programs = found.filter((p) => p.school === school && degreeLevel(p) === level);
      if (programs.length) out.push({ school, level, programs });
    }
  }
  return out;
}

/** Schools with at least one program, in list order. */
export function degreeSchools(custom: DegreePack[] = []): string[] {
  return [...new Set(listDegrees(custom).map((p) => p.school))];
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const text = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
/** Course codes: letters, digits, spaces, dots, dashes and slashes ("D322", "CS 101", "MATH-2850"). */
const CODE_RE = /^[A-Za-z0-9][A-Za-z0-9 ./-]{0,23}$/;

/** The longest `sourceNote` a degree pack may keep (the text read from an imported plan). */
export const MAX_SOURCE_NOTE = 60_000;

/** Every problem with a degree pack (of any origin: reads untrusted shapes safely). [] = valid. */
export function degreeErrors(p: DegreePack): string[] {
  const x = p as unknown as Record<string, unknown>;
  const errs: string[] = [];
  for (const k of ["id", "school", "name", "programCode", "catalogVersion"] as const) {
    if (!text(x[k])) errs.push(`"${k}" is missing or is not text`);
  }
  if (text(x.id) && !/^[a-z0-9][a-z0-9._-]*$/i.test(x.id)) errs.push("the id may only use letters, numbers, dots, dashes and underscores");
  if (typeof x.officialUrl !== "string" || !(x.officialUrl === "" || x.officialUrl.startsWith("https://"))) errs.push("officialUrl must be an https URL or empty");
  for (const k of ["programUrl", "catalogUrl"] as const) {
    if (x[k] !== undefined && !(typeof x[k] === "string" && x[k].startsWith("https://"))) errs.push(`${k} must be an https URL`);
  }
  if (typeof x.retrieved !== "string" || !DAY_RE.test(x.retrieved)) errs.push("retrieved must be YYYY-MM-DD");
  if (x.catalogDate !== undefined && !(typeof x.catalogDate === "string" && DAY_RE.test(x.catalogDate))) errs.push("catalogDate must be YYYY-MM-DD");
  if (!Array.isArray(x.courses) || !x.courses.length) return [...errs, '"courses" must be a list with at least one course'];
  const codes = new Set<string>();
  let sum = 0;
  x.courses.forEach((c: unknown, i) => {
    if (!obj(c)) return void errs.push(`course number ${i + 1} is not an object`);
    const label = `course ${text(c.code) ? c.code : `number ${i + 1}`}`;
    if (!text(c.code) || !CODE_RE.test(c.code)) errs.push(`${label}: the code must be up to 24 letters, numbers, spaces, dots, dashes or slashes`);
    else if (codes.has(c.code.toLowerCase())) errs.push(`${label} is listed twice`);
    else codes.add(c.code.toLowerCase());
    if (!text(c.title)) errs.push(`${label}: "title" is missing or is not text`);
    if (!(typeof c.cus === "number" && Number.isFinite(c.cus) && c.cus > 0 && c.cus <= 30)) errs.push(`${label}: units must be a number above 0 and at most 30`);
    else sum += c.cus;
    if (c.term !== undefined && !(Number.isInteger(c.term) && (c.term as number) >= 1)) errs.push(`${label}: term must be a whole number from 1`);
    if (c.area !== undefined && !text(c.area)) errs.push(`${label}: area must be text`);
    if (c.elective !== undefined && typeof c.elective !== "boolean") errs.push(`${label}: elective must be true or false`);
    if (c.cert !== undefined) {
      const ids = obj(c.cert) ? c.cert.packIds : undefined;
      if (!obj(c.cert) || !text(c.cert.name)) errs.push(`${label}: cert needs a name`);
      else if (ids !== undefined && (!Array.isArray(ids) || ids.some((id) => !text(id)))) errs.push(`${label}: cert.packIds must be a list of pack ids`);
    }
  });
  if (x.sourceNote !== undefined && !(typeof x.sourceNote === "string" && x.sourceNote.length <= MAX_SOURCE_NOTE)) {
    errs.push(`sourceNote must be text of at most ${MAX_SOURCE_NOTE} characters`);
  }
  if (!(typeof x.totalCUs === "number" && Number.isFinite(x.totalCUs))) errs.push('"totalCUs" must be a number');
  else if (Math.abs(x.totalCUs - sum) > 0.01) errs.push(`the courses add up to ${sum} units, totalCUs is ${x.totalCUs}`);
  return errs;
}

/** A clean copy holding only the known fields (for saved custom degrees). Assumes `degreeErrors` found nothing. */
export function cleanDegree(p: DegreePack): DegreePack {
  return {
    kind: "degree", id: p.id, school: p.school, name: p.name, programCode: p.programCode, catalogVersion: p.catalogVersion,
    ...(p.catalogDate ? { catalogDate: p.catalogDate } : {}),
    totalCUs: p.totalCUs, officialUrl: p.officialUrl,
    ...(p.programUrl ? { programUrl: p.programUrl } : {}),
    ...(p.catalogUrl ? { catalogUrl: p.catalogUrl } : {}),
    retrieved: p.retrieved,
    courses: p.courses.map(({ code, title, cus, term, area, cert, elective }) => ({
      code, title, cus,
      ...(term !== undefined ? { term } : {}),
      ...(area !== undefined ? { area } : {}),
      ...(cert ? { cert: { name: cert.name, ...(cert.packIds ? { packIds: [...cert.packIds] } : {}) } } : {}),
      ...(elective ? { elective: true } : {}),
    })),
    ...(p.sourceNote ? { sourceNote: p.sourceNote } : {}),
  };
}

/** Custom degrees from saved data that still pass the checks, with no bundled id and no id twice. */
export function customDegreesOf(v: unknown): DegreePack[] {
  const out: DegreePack[] = [];
  for (const raw of Array.isArray(v) ? v : []) {
    if (!obj(raw) || raw.kind !== "degree") continue;
    const p = raw as unknown as DegreePack;
    if (degreeErrors(p).length || isBundledDegree(p.id) || out.some((d) => d.id === p.id)) continue;
    out.push(cleanDegree(p));
  }
  return out;
}

export type DegreeRead = { pack: DegreePack; errors?: undefined } | { pack?: undefined; errors: string[] };

/**
 * An exported degree file (JSON of one degree pack), checked like any pack: every problem, or a clean copy. A bundled id
 * or one already imported is refused.
 */
export function checkDegreeFile(raw: unknown, custom: DegreePack[]): DegreeRead {
  if (!obj(raw) || raw.kind !== "degree") return { errors: ['the file must hold one degree pack object with "kind": "degree"'] };
  const p = raw as unknown as DegreePack;
  const errors = degreeErrors(p);
  if (text(p.id) && isBundledDegree(p.id)) errors.push(`the id "${p.id}" belongs to a built-in program; give yours a different id`);
  else if (text(p.id) && custom.some((d) => d.id === p.id)) errors.push(`a custom degree with the id "${p.id}" is already imported; use a different id`);
  return errors.length ? { errors } : { pack: cleanDegree(p) };
}
