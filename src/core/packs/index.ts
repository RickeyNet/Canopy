import {
  CERT_LEVELS, COURSE_PLATFORMS, SOURCE_KINDS, VENDORS, isCoursePack, isDegreePack,
  type AnyPack, type AppData, type CertPack, type CertRenewal, type CoursePack, type CoursePath, type DegreePack, type Pack,
} from "../types";
import { checkDegreeFile, degreeErrors } from "./degrees";
import scor from "./scor-350-701.json";
import secplus from "./secplus-sy0-801.json";
import aplus1 from "./aplus-220-1201.json";
import aplus2 from "./aplus-220-1202.json";
import netplus from "./netplus-n10-009.json";
import cysa from "./cysa-cs0-004.json";
import pentest from "./pentest-pt0-003.json";
import linuxplus from "./linuxplus-xk0-006.json";
import cloudplus from "./cloudplus-cv0-004.json";
import serverplus from "./serverplus-sk0-005.json";
import dataplus from "./dataplus-da0-002.json";
import securityx from "./securityx-cas-005.json";
import ccna from "./ccna-200-301.json";
import ccnaauto from "./ccnaauto-200-901.json";
import encor from "./encor-350-401.json";
import sncf from "./sncf-300-710.json";
import sise from "./sise-300-715.json";
import ssca from "./ssca-300-740.json";
import sdsi from "./sdsi-300-745.json";
import enarsi from "./enarsi-300-410.json";
import ensdwi from "./ensdwi-300-415.json";
import ensld from "./ensld-300-420.json";
import enauto from "./enauto-300-435.json";
import encc from "./encc-300-440.json";
import enna from "./enna-300-445.json";
import clf from "./aws-clf-c02.json";
import saa from "./aws-saa-c03.json";
import aif from "./aws-aif-c01.json";
import dva from "./aws-dva-c03.json";
import soa from "./aws-soa-c03.json";
import dea from "./aws-dea-c01.json";
import mla from "./aws-mla-c02.json";
import sap from "./aws-sap-c03.json";
import dop from "./aws-dop-c02.json";
import aip from "./aws-aip-c01.json";
import scs from "./aws-scs-c03.json";
import msAi901 from "./ms-ai-901.json";
import msAi103 from "./ms-ai-103.json";
import msAi200 from "./ms-ai-200.json";
import msAi300 from "./ms-ai-300.json";
import msAi500 from "./ms-ai-500.json";
import msDp900 from "./ms-dp-900.json";
import msDp300 from "./ms-dp-300.json";
import msDp420 from "./ms-dp-420.json";
import msDp750 from "./ms-dp-750.json";
import msDp800 from "./ms-dp-800.json";
import msAz900 from "./ms-az-900.json";
import msAz104 from "./ms-az-104.json";
import msAz700 from "./ms-az-700.json";
import msAz802 from "./ms-az-802.json";
import msAz305 from "./ms-az-305.json";
import msAz400 from "./ms-az-400.json";
import msAz401 from "./ms-az-401.json";
import msAz140 from "./ms-az-140.json";
import msAz120 from "./ms-az-120.json";
import panwCyberApprentice from "./panw-cyber-apprentice.json";
import panwCyberPractitioner from "./panw-cyber-practitioner.json";
import panwNetsecProfessional from "./panw-netsec-professional.json";
import panwNetsecAnalyst from "./panw-netsec-analyst.json";
import panwNgfwEngineer from "./panw-ngfw-engineer.json";
import panwSdWanEngineer from "./panw-sd-wan-engineer.json";
import panwSseEngineer from "./panw-sse-engineer.json";
import panwNetsecArchitect from "./panw-netsec-architect.json";
import panwSecopsProfessional from "./panw-secops-professional.json";
import panwXsiamAnalyst from "./panw-xsiam-analyst.json";
import panwXdrAnalyst from "./panw-xdr-analyst.json";
import panwXsiamEngineer from "./panw-xsiam-engineer.json";
import panwXdrEngineer from "./panw-xdr-engineer.json";
import panwXsoarEngineer from "./panw-xsoar-engineer.json";
import panwSecopsArchitect from "./panw-secops-architect.json";
import panwCloudsecProfessional from "./panw-cloudsec-professional.json";
import panwCloudsecEngineer from "./panw-cloudsec-engineer.json";
import panwIamEngineer from "./panw-iam-engineer.json";
import panwEpmEngineer from "./panw-epm-engineer.json";
import panwPamSaasEngineer from "./panw-pam-saas-engineer.json";
import panwPamShEngineer from "./panw-pam-sh-engineer.json";
import panwPamShAnalyst from "./panw-pam-sh-analyst.json";
import arubaCampusAssoc from "./aruba-campus-assoc-hpe6-a85.json";
import arubaCampusPro from "./aruba-campus-pro-hpe7-a01.json";
import arubaSecurityAssoc from "./aruba-security-assoc-hpe6-a78.json";
import arubaSecurityPro from "./aruba-security-pro-hpe7-a02.json";
import arubaSwitchingAssoc from "./aruba-switching-assoc-hpe6-a86.json";
import arubaSwitchingPro from "./aruba-switching-pro-hpe7-a08.json";
import htbCjca from "./htb-cjca.json";
import htbCpts from "./htb-cpts.json";
import htbCwes from "./htb-cwes.json";
import htbCdsa from "./htb-cdsa.json";
import htbCwee from "./htb-cwee.json";
import htbCape from "./htb-cape.json";
import htbCwpe from "./htb-cwpe.json";
import htbCoae from "./htb-coae.json";
import htbCdep from "./htb-cdep.json";
import { COURSE_PACKS } from "./courses";

/** Bundled packs. To add one: drop a JSON file here and register it (certs below, courses in `courses.ts`). */
const PACKS: Record<string, Pack> = {
  [scor.id]: scor as CertPack,
  [secplus.id]: secplus as CertPack,
  [aplus1.id]: aplus1 as CertPack,
  [aplus2.id]: aplus2 as CertPack,
  [netplus.id]: netplus as CertPack,
  [cysa.id]: cysa as CertPack,
  [pentest.id]: pentest as CertPack,
  [linuxplus.id]: linuxplus as CertPack,
  [cloudplus.id]: cloudplus as CertPack,
  [serverplus.id]: serverplus as CertPack,
  [dataplus.id]: dataplus as CertPack,
  [securityx.id]: securityx as CertPack,
  [ccna.id]: ccna as CertPack,
  [ccnaauto.id]: ccnaauto as CertPack,
  [encor.id]: encor as CertPack,
  [sncf.id]: sncf as CertPack,
  [sise.id]: sise as CertPack,
  [ssca.id]: ssca as CertPack,
  [sdsi.id]: sdsi as CertPack,
  [enarsi.id]: enarsi as CertPack,
  [ensdwi.id]: ensdwi as CertPack,
  [ensld.id]: ensld as CertPack,
  [enauto.id]: enauto as CertPack,
  [encc.id]: encc as CertPack,
  [enna.id]: enna as CertPack,
  [clf.id]: clf as CertPack,
  [saa.id]: saa as CertPack,
  [aif.id]: aif as CertPack,
  [dva.id]: dva as CertPack,
  [soa.id]: soa as CertPack,
  [dea.id]: dea as CertPack,
  [mla.id]: mla as CertPack,
  [sap.id]: sap as CertPack,
  [dop.id]: dop as CertPack,
  [aip.id]: aip as CertPack,
  [scs.id]: scs as CertPack,
  [msAz900.id]: msAz900 as CertPack,
  [msAz104.id]: msAz104 as CertPack,
  [msAz700.id]: msAz700 as CertPack,
  [msAz802.id]: msAz802 as CertPack,
  [msAz305.id]: msAz305 as CertPack,
  [msAz400.id]: msAz400 as CertPack,
  [msAz401.id]: msAz401 as CertPack,
  [msAz140.id]: msAz140 as CertPack,
  [msAz120.id]: msAz120 as CertPack,
  [msAi901.id]: msAi901 as CertPack,
  [msAi103.id]: msAi103 as CertPack,
  [msAi200.id]: msAi200 as CertPack,
  [msAi300.id]: msAi300 as CertPack,
  [msAi500.id]: msAi500 as CertPack,
  [msDp900.id]: msDp900 as CertPack,
  [msDp300.id]: msDp300 as CertPack,
  [msDp420.id]: msDp420 as CertPack,
  [msDp750.id]: msDp750 as CertPack,
  [msDp800.id]: msDp800 as CertPack,
  [panwCyberApprentice.id]: panwCyberApprentice as CertPack,
  [panwCyberPractitioner.id]: panwCyberPractitioner as CertPack,
  [panwNetsecProfessional.id]: panwNetsecProfessional as CertPack,
  [panwNetsecAnalyst.id]: panwNetsecAnalyst as CertPack,
  [panwNgfwEngineer.id]: panwNgfwEngineer as CertPack,
  [panwSdWanEngineer.id]: panwSdWanEngineer as CertPack,
  [panwSseEngineer.id]: panwSseEngineer as CertPack,
  [panwNetsecArchitect.id]: panwNetsecArchitect as CertPack,
  [panwSecopsProfessional.id]: panwSecopsProfessional as CertPack,
  [panwXsiamAnalyst.id]: panwXsiamAnalyst as CertPack,
  [panwXdrAnalyst.id]: panwXdrAnalyst as CertPack,
  [panwXsiamEngineer.id]: panwXsiamEngineer as CertPack,
  [panwXdrEngineer.id]: panwXdrEngineer as CertPack,
  [panwXsoarEngineer.id]: panwXsoarEngineer as CertPack,
  [panwSecopsArchitect.id]: panwSecopsArchitect as CertPack,
  [panwCloudsecProfessional.id]: panwCloudsecProfessional as CertPack,
  [panwCloudsecEngineer.id]: panwCloudsecEngineer as CertPack,
  [panwIamEngineer.id]: panwIamEngineer as CertPack,
  [panwEpmEngineer.id]: panwEpmEngineer as CertPack,
  [panwPamSaasEngineer.id]: panwPamSaasEngineer as CertPack,
  [panwPamShEngineer.id]: panwPamShEngineer as CertPack,
  [panwPamShAnalyst.id]: panwPamShAnalyst as CertPack,
  [arubaCampusAssoc.id]: arubaCampusAssoc as CertPack,
  [arubaCampusPro.id]: arubaCampusPro as CertPack,
  [arubaSecurityAssoc.id]: arubaSecurityAssoc as CertPack,
  [arubaSecurityPro.id]: arubaSecurityPro as CertPack,
  [arubaSwitchingAssoc.id]: arubaSwitchingAssoc as CertPack,
  [arubaSwitchingPro.id]: arubaSwitchingPro as CertPack,
  [htbCjca.id]: htbCjca as CertPack,
  [htbCpts.id]: htbCpts as CertPack,
  [htbCwes.id]: htbCwes as CertPack,
  [htbCdsa.id]: htbCdsa as CertPack,
  [htbCwee.id]: htbCwee as CertPack,
  [htbCape.id]: htbCape as CertPack,
  [htbCwpe.id]: htbCwpe as CertPack,
  [htbCoae.id]: htbCoae as CertPack,
  [htbCdep.id]: htbCdep as CertPack,
  ...Object.fromEntries(COURSE_PACKS.map((p) => [p.id, p])),
};

/** `custom` is `AppData.customPacks`: imported packs live in the saved data, not here. Certs and courses. */
export function listPacks(custom: Pack[] = []): Pack[] {
  return [...Object.values(PACKS), ...custom];
}

export const isBundledPack = (id: string) => Object.prototype.hasOwnProperty.call(PACKS, id);

export function findPack(id: string, custom: Pack[] = []): Pack | undefined {
  return isBundledPack(id) ? PACKS[id] : custom.find((p) => p.id === id);
}

export function loadPack(id: string, custom: Pack[] = []): Pack {
  const p = findPack(id, custom);
  if (!p) throw new Error(`Unknown pack: ${id}`);
  return p;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Skill tags: lower case letters, digits, "+", "#", "." and "-" ("python", "c#", "node.js"). */
const SKILL_RE = /^[a-z0-9][a-z0-9+#.-]*$/;

/** Returns a list of problems; [] means the pack is valid. Each kind (cert, course, degree) is checked for its own fields. */
export function validatePack(p: AnyPack): string[] {
  if (isDegreePack(p)) return degreeErrors(p);
  const errs = isCoursePack(p) ? courseErrors(p) : certErrors(p);
  if (typeof p.retrieved !== "string" || !DAY_RE.test(p.retrieved)) errs.push("retrieved must be YYYY-MM-DD");
  for (const s of p.subtopics) {
    if (s.details !== undefined && (!Array.isArray(s.details) || s.details.some((x) => typeof x !== "string" || !x.trim()))) {
      errs.push(`subtopic ${s.id} has empty or non-text details`);
    }
  }
  for (const src of p.suggestedSources ?? []) {
    if (!src.name?.trim() || !src.url?.startsWith("https://")) errs.push(`suggested source ${String(src.name)} needs a name and an https URL`);
  }
  const domainIds = new Set<string>();
  for (const d of p.domains) {
    if (domainIds.has(d.id)) errs.push(`duplicate domain id ${d.id}`);
    domainIds.add(d.id);
  }
  const lessonIds = new Set<string>();
  for (const s of p.subtopics) {
    if (s.lessons === undefined) continue;
    if (!isCoursePack(p) || !Array.isArray(s.lessons) || !s.lessons.length) {
      errs.push(`subtopic ${s.id}: lessons are a non-empty list, on course chapters only`);
      continue;
    }
    for (const l of s.lessons) {
      if (lessonIds.has(l.id)) errs.push(`duplicate lesson id ${l.id}`);
      lessonIds.add(l.id);
      if (typeof l.id !== "string" || !l.id || typeof l.title !== "string" || !l.title.trim() || typeof l.kind !== "string" ||
        !Number.isInteger(l.steps) || l.steps < 1) errs.push(`chapter ${s.id} has a lesson without an id, title, kind or steps`);
    }
  }
  const subIds = new Set<string>();
  for (const s of p.subtopics) {
    if (subIds.has(s.id)) errs.push(`duplicate subtopic id ${s.id}`);
    subIds.add(s.id);
    if (!domainIds.has(s.domainId)) errs.push(`subtopic ${s.id} has unknown domain ${s.domainId}`);
  }
  for (const d of p.domains) {
    if (!p.subtopics.some((s) => s.domainId === d.id)) errs.push(`domain ${d.id} has no subtopics`);
  }
  return errs;
}

function certErrors(p: CertPack): string[] {
  const errs: string[] = [];
  if (!VENDORS.includes(p.vendor)) errs.push(`unknown vendor ${String(p.vendor)}`);
  if (!CERT_LEVELS.includes(p.level)) errs.push(`unknown level ${String(p.level)}`);
  if (typeof p.officialUrl !== "string" || !p.officialUrl.startsWith("https://")) errs.push("officialUrl must be an https URL");
  if (p.passingScore !== undefined && !(p.passingScore > 0 && p.passingScore <= p.scoreScale)) {
    errs.push(`passingScore ${p.passingScore} is outside 1..${p.scoreScale}`);
  }
  const sum = p.domains.reduce((s, d) => s + d.weight, 0);
  if (sum !== 100) errs.push(`domain weights sum to ${sum}, expected 100`);
  if (p.renewal !== undefined) errs.push(...renewalErrors(p.renewal as unknown, p.id));
  if (p.note !== undefined && typeof p.note !== "string") errs.push("note must be text");
  return errs;
}

const positive = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v > 0;

/** Problems with a cert's renewal block (optional: a custom pack may leave it out). Reads untrusted shapes safely. */
export function renewalErrors(r: unknown, selfId: string): string[] {
  if (!r || typeof r !== "object" || Array.isArray(r)) return ["renewal must be an object"];
  const x = r as Record<string, unknown>;
  const errs: string[] = [];
  const years = x.validityYears;
  if (years !== null && !(typeof years === "number" && Number.isInteger(years) && years >= 1 && years <= 10)) {
    errs.push("renewal.validityYears must be a whole number of years from 1 to 10, or null when the cert never expires");
  }
  if (x.ceCredits !== undefined && !positive(x.ceCredits)) errs.push("renewal.ceCredits must be a number above 0");
  if (x.renewedBy !== undefined) {
    if (!Array.isArray(x.renewedBy) || x.renewedBy.some((id) => typeof id !== "string" || !id.trim())) errs.push("renewal.renewedBy must be a list of pack ids");
    else if (x.renewedBy.includes(selfId)) errs.push("renewal.renewedBy lists the pack itself");
  }
  if (x.renewedByHigher !== undefined && typeof x.renewedByHigher !== "boolean") errs.push("renewal.renewedByHigher must be true or false");
  if (x.ceFrom !== undefined) {
    if (!x.ceFrom || typeof x.ceFrom !== "object" || Array.isArray(x.ceFrom) || Object.values(x.ceFrom).some((n) => !positive(n))) {
      errs.push("renewal.ceFrom must map pack ids to credits above 0");
    } else if (selfId in x.ceFrom) errs.push("renewal.ceFrom lists the pack itself");
    if (x.ceCredits === undefined) errs.push("renewal.ceFrom needs renewal.ceCredits");
  }
  if (years === null && (x.ceCredits !== undefined || x.renewedBy !== undefined || x.renewedByHigher !== undefined || x.ceFrom !== undefined)) {
    errs.push("a cert that never expires has no renewal rules");
  }
  if (x.note !== undefined && typeof x.note !== "string") errs.push("renewal.note must be text");
  if (typeof x.policyUrl !== "string" || !x.policyUrl.startsWith("https://")) errs.push("renewal.policyUrl must be an https URL");
  if (typeof x.retrieved !== "string" || !DAY_RE.test(x.retrieved)) errs.push("renewal.retrieved must be YYYY-MM-DD");
  return errs;
}

/** Platforms with no public course pages: a custom course from them may have no URL. */
const URL_OPTIONAL: CoursePack["platform"][] = ["Mimo", "Custom"];

function courseErrors(p: CoursePack): string[] {
  const errs: string[] = [];
  if (!COURSE_PLATFORMS.includes(p.platform)) errs.push(`unknown platform ${String(p.platform)}`);
  const url = typeof p.officialUrl === "string" ? p.officialUrl : undefined;
  if (!(url?.startsWith("https://") || (url === "" && URL_OPTIONAL.includes(p.platform)))) {
    errs.push(`officialUrl must be an https URL${URL_OPTIONAL.includes(p.platform) ? " or empty" : ""}`);
  }
  if (!Array.isArray(p.skills) || !p.skills.length) errs.push("skills must list at least one skill");
  else {
    for (const k of p.skills) if (typeof k !== "string" || !SKILL_RE.test(k)) errs.push(`skill ${String(k)} must be lower case, like "python"`);
    if (new Set(p.skills).size !== p.skills.length) errs.push("a skill is listed twice");
  }
  if (p.paths !== undefined) {
    if (!Array.isArray(p.paths) || !p.paths.length) errs.push("paths must list at least one path");
    else {
      for (const at of p.paths) {
        const { id, name, order } = at ?? {};
        if (typeof id !== "string" || !id.trim() || typeof name !== "string" || !name.trim()) errs.push("a path needs an id and a name");
        if (!(Number.isInteger(order) && order >= 1)) errs.push(`path order ${String(order)} must be a whole number from 1`);
      }
      const ids = p.paths.map((at) => at?.id);
      if (new Set(ids).size !== ids.length) errs.push("a path is listed twice");
    }
  }
  if ("path" in p) errs.push('a course lists its paths in "paths"');
  if (p.note !== undefined && typeof p.note !== "string") errs.push("note must be text");
  for (const k of ["vendor", "level", "examCode", "blueprintVersion", "scoreScale", "passingScore", "renewal"]) {
    if (k in p) errs.push(`a course has no ${k}`);
  }
  // Equal parts of 100: three parts may be 33.34, 33.33, 33.33.
  const sum = p.domains.reduce((s, d) => s + d.weight, 0);
  if (Math.abs(sum - 100) > 0.01) errs.push(`domain weights sum to ${sum}, expected 100`);
  const ws = p.domains.map((d) => d.weight);
  if (ws.length && Math.max(...ws) - Math.min(...ws) > 0.01 + 1e-9) errs.push("a course's parts must have equal weights");
  return errs;
}

/** Subtopic -> its domain, for quick lookups. */
export function domainOf(p: Pack, subtopicId: string): string | undefined {
  return p.subtopics.find((s) => s.id === subtopicId)?.domainId;
}

/** The pack a track studies, or undefined when the track or pack is unknown. */
export function packOfTrack(data: AppData, trackId: string): Pack | undefined {
  const t = data.tracks.find((x) => x.id === trackId);
  return t ? findPack(t.packId, data.customPacks) : undefined;
}

export type PackRead = { pack: Pack; errors?: undefined } | { pack?: undefined; errors: string[] };

/** Read an imported pack file. `custom` is the packs already imported. */
export function readPackFile(text: string, custom: Pack[]): PackRead {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (e) {
    return { errors: [`the file is not valid JSON (${e instanceof Error ? e.message : String(e)})`] };
  }
  return checkPack(raw, custom);
}

export type AnyPackRead =
  | { pack: Pack; degree?: undefined; errors?: undefined }
  | { degree: DegreePack; pack?: undefined; errors?: undefined }
  | { pack?: undefined; degree?: undefined; errors: string[] };

/** Read an imported file holding a cert, course or degree pack (`"kind": "degree"`), each checked for its own kind. */
export function readAnyPackFile(text: string, custom: Pack[], customDegrees: DegreePack[]): AnyPackRead {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (e) {
    return { errors: [`the file is not valid JSON (${e instanceof Error ? e.message : String(e)})`] };
  }
  if (isObj(raw) && raw.kind === "degree") {
    const read = checkDegreeFile(raw, customDegrees);
    return read.pack ? { degree: read.pack } : { errors: read.errors };
  }
  return checkPack(raw, custom);
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";

/** Every problem with an untrusted pack (a cert or a course), or a clean copy holding only the known fields. */
export function checkPack(raw: unknown, custom: Pack[]): PackRead {
  if (!isObj(raw)) return { errors: ["the file must hold one cert pack object"] };
  if (raw.kind !== undefined && raw.kind !== "cert" && raw.kind !== "course") return { errors: ['"kind" must be "cert" or "course"'] };
  const course = raw.kind === "course";
  const errors: string[] = [];
  /** A taken or unusable id: reported beside the rest, without stopping the content checks. */
  const idErrors: string[] = [];
  for (const k of course ? (["id", "name"] as const) : (["id", "name", "examCode", "blueprintVersion"] as const)) {
    if (!isText(raw[k])) errors.push(`"${k}" is missing or is not text`);
  }
  if (isText(raw.id)) {
    if (!/^[a-z0-9][a-z0-9._-]*$/i.test(raw.id)) idErrors.push("the id may only use letters, numbers, dots, dashes and underscores");
    else if (isBundledPack(raw.id)) idErrors.push(`the id "${raw.id}" belongs to a built-in pack; give yours a different id`);
    else if (custom.some((p) => p.id === raw.id)) idErrors.push(`a custom pack with the id "${raw.id}" is already imported; delete it first or use a different id`);
  }
  if (course) {
    if (typeof raw.officialUrl !== "string") errors.push('"officialUrl" must be text');
    if (!Array.isArray(raw.skills) || raw.skills.some((k) => typeof k !== "string")) errors.push('"skills" must be a list of text');
    // "path" (one path) is the older form of "paths"; cleanCourse turns it into a list of one.
    if (raw.path !== undefined && !isObj(raw.path)) errors.push('"path" must be an object with an id, a name and an order');
    if (raw.paths !== undefined && !(Array.isArray(raw.paths) && raw.paths.every(isObj))) {
      errors.push('"paths" must be a list of objects, each with an id, a name and an order');
    }
    if (raw.path !== undefined && raw.paths !== undefined) errors.push('give either "paths" or the older "path", not both');
  } else {
    if (!(typeof raw.scoreScale === "number" && Number.isFinite(raw.scoreScale) && raw.scoreScale > 0)) errors.push('"scoreScale" must be a number above 0');
    if (raw.passingScore !== undefined && typeof raw.passingScore !== "number") errors.push('"passingScore" must be a number');
  }

  const list = (key: string, v: unknown, each: (x: Record<string, unknown>, label: string) => void, noun: string) => {
    if (!Array.isArray(v) || !v.length) return void errors.push(`"${key}" must be a list with at least one ${noun}`);
    v.forEach((x, i) => {
      if (!isObj(x)) errors.push(`${noun} number ${i + 1} is not an object`);
      else each(x, `${noun} ${isText(x.id) ? x.id : isText(x.name) ? x.name : `number ${i + 1}`}`);
    });
  };
  const need = (x: Record<string, unknown>, label: string, keys: string[]) => {
    for (const k of keys) if (!isText(x[k])) errors.push(`${label}: "${k}" is missing or is not text`);
  };
  list("domains", raw.domains, (d, label) => {
    need(d, label, ["id", "name"]);
    if (!(typeof d.weight === "number" && Number.isFinite(d.weight) && d.weight > 0)) errors.push(`${label}: weight must be a number above 0`);
  }, course ? "part" : "domain");
  list("subtopics", raw.subtopics, (s, label) => need(s, label, ["id", "domainId", "text"]), course ? "chapter" : "topic");
  if (raw.suggestedSources !== undefined) {
    if (!Array.isArray(raw.suggestedSources)) errors.push('"suggestedSources" must be a list');
    else {
      const names = new Set<unknown>();
      raw.suggestedSources.forEach((s: unknown, i) => {
        if (!isObj(s) || !isText(s.name) || !isText(s.url)) return void errors.push(`suggested source number ${i + 1} needs a name and an https URL`);
        if (!SOURCE_KINDS.includes(s.kind as never)) errors.push(`suggested source ${s.name}: "kind" must be one of ${SOURCE_KINDS.join(", ")}`);
        if (names.has(s.name)) errors.push(`suggested source ${s.name} is listed twice`);
        names.add(s.name);
      });
    }
  }
  // validatePack reads these lists and fields, so it only runs once their shapes are right.
  if (errors.length) {
    if (course) {
      if (!COURSE_PLATFORMS.includes(raw.platform as never)) errors.push(`unknown platform ${String(raw.platform)}`);
    } else {
      if (!VENDORS.includes(raw.vendor as never)) errors.push(`unknown vendor ${String(raw.vendor)}`);
      if (!CERT_LEVELS.includes(raw.level as never)) errors.push(`unknown level ${String(raw.level)}`);
    }
    return { errors: [...idErrors, ...errors] };
  }
  const clean = course ? cleanCourse(raw as unknown as CourseFile) : cleanCert(raw as unknown as CertPack);
  const problems = [...idErrors, ...validatePack(clean)];
  if (problems.length) return { errors: problems };
  return { pack: clean };
}

type Base = Pick<Pack, "domains" | "subtopics" | "suggestedSources">;
const cleanLists = (p: Base): Base => ({
  domains: p.domains.map(({ id, name, weight }) => ({ id, name, weight })),
  subtopics: p.subtopics.map(({ id, domainId, text, details, lessons }) => ({
    id, domainId, text, ...(details ? { details: [...details] } : {}),
    ...(Array.isArray(lessons) ? { lessons: lessons.map((l) => (l && typeof l === "object" ? { id: l.id, title: l.title, kind: l.kind, steps: l.steps } : l)) } : {}),
  })),
  ...(p.suggestedSources ? { suggestedSources: p.suggestedSources.map(({ name, kind, url }) => ({ name, kind, url })) } : {}),
});

function cleanCert(p: CertPack): CertPack {
  return {
    id: p.id, name: p.name, vendor: p.vendor, level: p.level, examCode: p.examCode, blueprintVersion: p.blueprintVersion,
    scoreScale: p.scoreScale, ...(p.passingScore !== undefined ? { passingScore: p.passingScore } : {}),
    officialUrl: p.officialUrl, retrieved: p.retrieved,
    ...(p.renewal !== undefined ? { renewal: cleanRenewal(p.renewal) } : {}),
    ...(p.note !== undefined ? { note: p.note } : {}),
    ...cleanLists(p),
  };
}

/** Only the known renewal fields. A wrong shape is kept as it is, for `renewalErrors` to report. */
function cleanRenewal(r: CertRenewal): CertRenewal {
  if (!r || typeof r !== "object" || Array.isArray(r)) return r;
  const { validityYears, ceCredits, renewedBy, renewedByHigher, ceFrom, note, policyUrl, retrieved } = r;
  return {
    validityYears,
    ...(ceCredits !== undefined ? { ceCredits } : {}),
    ...(renewedBy !== undefined ? { renewedBy: Array.isArray(renewedBy) ? [...renewedBy] : renewedBy } : {}),
    ...(renewedByHigher !== undefined ? { renewedByHigher } : {}),
    ...(ceFrom !== undefined ? { ceFrom: ceFrom && typeof ceFrom === "object" ? { ...ceFrom } : ceFrom } : {}),
    ...(note !== undefined ? { note } : {}),
    policyUrl, retrieved,
  };
}

/** A course as imported: may carry the older single `path` in place of `paths`. */
type CourseFile = CoursePack & { path?: CoursePath };

function cleanCourse(p: CourseFile): CoursePack {
  const paths = p.paths ?? (p.path ? [p.path] : undefined);
  return {
    kind: "course", id: p.id, name: p.name, platform: p.platform, skills: [...p.skills],
    ...(paths?.length ? { paths: paths.map(({ id, name, order }) => ({ id, name, order })) } : {}),
    officialUrl: p.officialUrl, retrieved: p.retrieved,
    ...(p.note !== undefined ? { note: p.note } : {}),
    ...cleanLists(p),
  };
}

/** Why a pack can't be deleted, or null when it can. */
export function packDeleteBlock(data: AppData, id: string): string | null {
  if (isBundledPack(id)) return "This pack is built in and can't be deleted.";
  const pack = findPack(id, data.customPacks);
  if (!pack) return null;
  const track = data.tracks.find((t) => t.packId === id);
  if (track) {
    const n = data.entries.filter((e) => e.trackId === track.id).length;
    const current = (data.profile.activeTrackIds ?? []).includes(track.id) ? ", your current goal" : "";
    return `"${pack.name}" can't be deleted: your study track "${pack.name}" (${n} logged session${n === 1 ? "" : "s"}${current}) uses it.`;
  }
  if (data.profile.earned.some((e) => e.packId === id)) {
    return `"${pack.name}" can't be deleted: it is marked as earned on Profile. Untick it under Edit earned certs first.`;
  }
  return null;
}
