/**
 * The Skills screen's tree: which courses hang on which skill branch, which certs on which vendor branch, where every
 * node sits and how arrows move.
 */
import { currentConfidence } from "./confidence";
import { activeDegree, isDone, nextCourse } from "./degree";
import { rankSubtopics } from "./nextSteps";
import { findPack, listPacks } from "./packs";
import { DERIVED, derivedTrophies, PATHS, STARTING_CERTS, suggestNext, type Trophy } from "./paths";
import { isCertPack, isCoursePack, SKILLS, VENDORS, type AppData, type CertPack, type CertTrack, type Day, type Vendor } from "./types";

export interface TreeBough {
  trackId: string;
  packId: string;
  name: string;
  /** Chapter ids in course order: one leaf each. */
  chapters: string[];
}
export interface TreeBranch {
  skill: string;
  boughs: TreeBough[];
}

/**
 * One branch per skill in `SKILLS` order, with a bough for every course track (active or not) whose course teaches
 * it, in the order the tracks were started. Cert tracks are left out. Ticks don't change the result.
 */
export function skillBranches(data: AppData): TreeBranch[] {
  const courses = data.tracks.flatMap((t) => {
    const pack = findPack(t.packId, data.customPacks);
    if (!pack || !isCoursePack(pack)) return [];
    return [{ skills: pack.skills, bough: { trackId: t.id, packId: pack.id, name: pack.name, chapters: pack.subtopics.map((s) => s.id) } }];
  });
  return SKILLS.map((skill) => ({ skill, boughs: courses.filter((c) => c.skills.includes(skill)).map((c) => c.bough) }));
}

/**
 * Minutes logged on each skill's courses, across all platforms, backfill included. A session on a two-skill course
 * counts for both skills.
 */
export function skillMinutes(data: AppData): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(SKILLS.map((s) => [s, 0]));
  for (const b of skillBranches(data)) {
    const tracks = new Set(b.boughs.map((x) => x.trackId));
    out[b.skill] = data.entries.reduce((sum, e) => (tracks.has(e.trackId) ? sum + e.minutes : sum), 0);
  }
  return out;
}

/** Courses: branch (skill), sapling, bough (course), leaf (chapter). Certs: branch (vendor), cert, domain (leaf). */
export type TreeNodeKind = "branch" | "sapling" | "bough" | "leaf" | "cert" | "domain";

export interface TreeNode {
  /** Unique in the tree: a two-skill course has its own nodes on each branch. */
  id: string;
  kind: TreeNodeKind;
  /** The branch the node hangs on: a skill, or `cert:<vendor>` on a vendor's branch. */
  skill: string;
  /** Set on every node of a vendor's branch. */
  vendor?: Vendor;
  trackId?: string;
  chapterId?: string;
  /** Cert and domain nodes: the cert's pack id, or a derived trophy's id for a capstone. */
  certId?: string;
  domainId?: string;
  /** Set on every node of the degree's branch (its skill is `degree:<track id>`). */
  degreeTrackId?: string;
  /** Degree boughs and leaves: the guide's area of study. */
  area?: string;
  /** Degree leaves: the course code. */
  courseCode?: string;
  /** Top-left corner and size of the node's hit area. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Visual row, top to bottom. */
  row: number;
}

export interface TreeLayout {
  width: number;
  height: number;
  /** In reading order: each branch, then its boughs, each followed by its leaves. */
  nodes: TreeNode[];
}

/** Sizes in SVG units (CSS pixels). Everything is a multiple of 4, the tree's "pixel". */
export const TREE = {
  /** Left edge of the trunk, of the limb hanging under each branch, and of the leaves. */
  trunkX: 8,
  limbX: 40,
  leafX: 72,
  /** Distance from one leaf to the next, across and down. */
  leaf: 20,
  branchHeight: 32,
  boughHeight: 24,
  saplingHeight: 48,
  certHeight: 24,
  /** Cert nodes step right this much per step along their path, at most `maxIndent` steps. */
  indent: 16,
  maxIndent: 4,
  gap: 16,
} as const;

/**
 * Where everything sits in a tree `width` wide: the skill branches, then a branch per vendor in `certs`. Leaves wrap
 * to the width. Course positions depend only on the courses and their chapters, so nothing moves as chapters are
 * ticked; cert positions depend on which certs are active (only those show their domains).
 */
export function layoutSkillTree(branches: TreeBranch[], width: number, certs: CertBranch[] = [], degree?: DegreeBranch): TreeLayout {
  const perRow = Math.max(1, Math.floor((width - TREE.leafX) / TREE.leaf));
  const nodes: TreeNode[] = [];
  let y = 0;
  let row = 0;
  const full = (x: number) => Math.max(TREE.leaf, width - x);

  for (const { skill, boughs } of branches) {
    nodes.push({ id: skill, kind: "branch", skill, x: TREE.limbX, y, width: full(TREE.limbX), height: TREE.branchHeight, row: row++ });
    y += TREE.branchHeight;
    if (!boughs.length) {
      nodes.push({ id: `${skill}|sapling`, kind: "sapling", skill, x: TREE.leafX, y, width: Math.min(200, full(TREE.leafX)), height: TREE.saplingHeight, row: row++ });
      y += TREE.saplingHeight;
    }
    for (const b of boughs) {
      const id = `${skill}|${b.trackId}`;
      nodes.push({ id, kind: "bough", skill, trackId: b.trackId, x: TREE.leafX, y, width: full(TREE.leafX), height: TREE.boughHeight, row: row++ });
      y += TREE.boughHeight;
      b.chapters.forEach((chapterId, i) => {
        nodes.push({
          id: `${id}|${chapterId}`, kind: "leaf", skill, trackId: b.trackId, chapterId,
          x: TREE.leafX + (i % perRow) * TREE.leaf, y: y + Math.floor(i / perRow) * TREE.leaf,
          width: TREE.leaf, height: TREE.leaf, row: row + Math.floor(i / perRow),
        });
      });
      const rows = Math.ceil(b.chapters.length / perRow);
      row += rows;
      y += rows * TREE.leaf + TREE.gap / 2;
    }
    y += TREE.gap;
  }

  for (const { vendor, certs: list } of certs) {
    const skill = `cert:${vendor}`;
    nodes.push({ id: skill, kind: "branch", skill, vendor, x: TREE.limbX, y, width: full(TREE.limbX), height: TREE.branchHeight, row: row++ });
    y += TREE.branchHeight;
    for (const c of list) {
      const id = `${skill}|${c.id}`;
      const x = TREE.leafX + Math.min(c.depth, TREE.maxIndent) * TREE.indent;
      const base = { skill, vendor, certId: c.id, ...(c.trackId ? { trackId: c.trackId } : {}) };
      nodes.push({ id, kind: "cert", ...base, x, y, width: full(x), height: TREE.certHeight, row: row++ });
      y += TREE.certHeight;
      if (!c.domains.length) continue;
      const fit = Math.max(1, Math.floor((width - x) / TREE.leaf));
      c.domains.forEach((domainId, i) => {
        nodes.push({
          id: `${id}|${domainId}`, kind: "domain", ...base, domainId,
          x: x + (i % fit) * TREE.leaf, y: y + Math.floor(i / fit) * TREE.leaf,
          width: TREE.leaf, height: TREE.leaf, row: row + Math.floor(i / fit),
        });
      });
      const rows = Math.ceil(c.domains.length / fit);
      row += rows;
      y += rows * TREE.leaf + TREE.gap / 2;
    }
    y += TREE.gap;
  }

  // The degree last, so starting one moves no course or cert: a bough per area of study, a leaf per course.
  if (degree) {
    const skill = `degree:${degree.trackId}`;
    const base = { skill, degreeTrackId: degree.trackId };
    nodes.push({ id: skill, kind: "branch", ...base, x: TREE.limbX, y, width: full(TREE.limbX), height: TREE.branchHeight, row: row++ });
    y += TREE.branchHeight;
    for (const { area, courses } of degree.areas) {
      const id = `${skill}|${area}`;
      nodes.push({ id, kind: "bough", ...base, area, x: TREE.leafX, y, width: full(TREE.leafX), height: TREE.boughHeight, row: row++ });
      y += TREE.boughHeight;
      courses.forEach((code, i) => {
        nodes.push({
          id: `${id}|${code}`, kind: "leaf", ...base, area, courseCode: code,
          x: TREE.leafX + (i % perRow) * TREE.leaf, y: y + Math.floor(i / perRow) * TREE.leaf,
          width: TREE.leaf, height: TREE.leaf, row: row + Math.floor(i / perRow),
        });
      });
      const rows = Math.ceil(courses.length / perRow);
      row += rows;
      y += rows * TREE.leaf + TREE.gap / 2;
    }
    y += TREE.gap;
  }
  return { width, height: y, nodes };
}

// ---- The degree: its own branch, a bough per area of study, a leaf per course. ----

export interface DegreeBranch {
  trackId: string;
  name: string;
  /** In the guide's order of first appearance; courses in the guide's order. */
  areas: { area: string; courses: string[] }[];
}

/** The pursued degree's branch, or undefined with none. Course states don't change it. */
export function degreeBranch(data: AppData): DegreeBranch | undefined {
  const d = activeDegree(data);
  if (!d) return undefined;
  const areas: DegreeBranch["areas"] = [];
  for (const c of d.pack.courses) {
    const area = c.area ?? "Courses";
    const at = areas.find((a) => a.area === area);
    if (at) at.courses.push(c.code);
    else areas.push({ area, courses: [c.code] });
  }
  return { trackId: d.track.id, name: d.pack.name, areas };
}

/** A degree leaf's look: done (passed or transferred), next (the course to work on next), or dim. */
export function degreeLeafState(data: AppData, code: string, today: Day): "done" | "next" | "dim" {
  const d = activeDegree(data);
  if (!d) return "dim";
  if (isDone(d.track.courses[code]?.status)) return "done";
  return nextCourse(d.pack, d.track, today)?.code === code ? "next" : "dim";
}

/**
 * The node a key moves to from `id`: Left/Right go through the reading order, Up/Down to the nearest node in the
 * row above or below, Home/End to the ends, PageUp/PageDown to the previous or next skill. Undefined: not a move.
 */
export function moveInTree(nodes: TreeNode[], id: string, key: string): string | undefined {
  const at = nodes.findIndex((n) => n.id === id);
  const here = nodes[at];
  if (!here) return undefined;
  const clamp = (i: number) => nodes[Math.max(0, Math.min(nodes.length - 1, i))].id;
  const nearest = (row: number) =>
    nodes.filter((n) => n.row === row).reduce<TreeNode | undefined>((a, n) => (!a || Math.abs(n.x - here.x) < Math.abs(a.x - here.x) ? n : a), undefined)?.id ?? id;
  const heads = nodes.filter((n) => n.kind === "branch");
  const head = heads.findIndex((n) => n.skill === here.skill);
  switch (key) {
    case "ArrowLeft": return clamp(at - 1);
    case "ArrowRight": return clamp(at + 1);
    case "ArrowUp": return nearest(here.row - 1);
    case "ArrowDown": return nearest(here.row + 1);
    case "Home": return clamp(0);
    case "End": return clamp(nodes.length - 1);
    // From inside a branch, PageUp goes to its own head first.
    case "PageUp": return here.kind === "branch" ? heads[Math.max(0, head - 1)]?.id : heads[head]?.id;
    case "PageDown": return heads[Math.min(heads.length - 1, head + 1)]?.id;
    default: return undefined;
  }
}

// ---- Certs: a branch per vendor, a node per cert in path order, exam domains as an active cert's leaves. ----

/** How a cert node looks: held, being studied, on the suggested-next list, or none of those. */
export type CertState = "earned" | "active" | "suggested" | "not-started";

export interface TreeCert {
  /** A pack id, or a derived trophy's id for a capstone. */
  id: string;
  name: string;
  state: CertState;
  /** Steps along the cert paths from a starting cert (0 = a starting cert). Capstones sit one past their parts. */
  depth: number;
  /** A derived trophy (CCNP Security, CompTIA A+): earned once its parts are. */
  capstone?: boolean;
  /** The cert's track, when one exists (active or not). */
  trackId?: string;
  /** Active: topics at the track's target confidence. Capstone: parts earned. Otherwise undefined. */
  progress?: { done: number; total: number };
  /** Exam domain ids, one leaf each: only for an active cert. */
  domains: string[];
}

export interface CertBranch {
  vendor: Vendor;
  certs: TreeCert[];
}

/**
 * Every cert's place in path order, depth-first: each cert is followed by the certs that follow it (and theirs) before
 * its next sibling. Depth is the fewest steps along `PATHS` from `STARTING_CERTS` (in order), then from any catalog cert
 * those don't reach; each cert sits once, under the last of its nearest predecessors (so SCOR sits under CCNA, not
 * Security+, and Network+ under both A+ cores), with siblings in breadth-first order. Returns id -> [order, depth].
 */
export function certPathOrder(catalog: string[]): Map<string, { order: number; depth: number }> {
  const seen = new Map<string, { seq: number; depth: number }>();
  const parent = new Map<string, string>();
  const roots: string[] = [];
  const walk = (starts: string[]) => {
    const queue = starts.filter((id) => !seen.has(id));
    for (const id of queue) {
      seen.set(id, { seq: seen.size, depth: 0 });
      roots.push(id);
    }
    while (queue.length) {
      const id = queue.shift()!;
      const depth = seen.get(id)!.depth + 1;
      for (const next of PATHS[id] ?? []) {
        const had = seen.get(next);
        if (!had) {
          seen.set(next, { seq: seen.size, depth });
          queue.push(next);
          parent.set(next, id);
        } else if (had.depth === depth && parent.has(next)) parent.set(next, id);
      }
    }
  };
  walk(STARTING_CERTS);
  for (const id of catalog) walk([id]);

  const children = new Map<string, string[]>();
  for (const id of seen.keys()) {
    const p = parent.get(id);
    if (p) children.set(p, [...(children.get(p) ?? []), id]);
  }
  const out = new Map<string, { order: number; depth: number }>();
  const visit = (id: string) => {
    out.set(id, { order: out.size, depth: seen.get(id)!.depth });
    for (const next of children.get(id) ?? []) visit(next);
  };
  for (const id of roots) visit(id);
  return out;
}

/** Share of a cert track's topics at or above its target confidence (Blueprint's ratings). */
export function certProgress(data: AppData, pack: CertPack, track: CertTrack): { done: number; total: number } {
  const done = pack.subtopics.filter((s) => currentConfidence(data, track.id, s.id) >= track.targetConfidence).length;
  return { done, total: pack.subtopics.length };
}

/**
 * One branch per vendor in `VENDORS` order (a vendor with no certs has an empty branch), each cert in path order and
 * each derived trophy as a capstone right after the last of its parts. State: earned beats active beats suggested.
 */
export function certBranches(data: AppData): CertBranch[] {
  const catalog = listPacks(data.customPacks).filter(isCertPack);
  const order = certPathOrder(catalog.map((p) => p.id));
  const held = new Set(data.profile.earned.map((e) => e.packId));
  const derived = new Set(derivedTrophies(data.profile.earned).map((t) => t.id));
  const active = new Set(data.profile.activeTrackIds ?? []);
  const suggested = new Set(suggestNext(data.profile.earned, catalog).filter((s) => s.shipped).map((s) => s.id));
  const byId = new Map(catalog.map((p) => [p.id, p]));

  const cert = (p: CertPack): TreeCert => {
    const track = data.tracks.find((t) => t.packId === p.id);
    const state: CertState = held.has(p.id) ? "earned" : track && active.has(track.id) ? "active" : suggested.has(p.id) ? "suggested" : "not-started";
    return {
      id: p.id, name: p.name, state, depth: order.get(p.id)?.depth ?? 0,
      ...(track ? { trackId: track.id } : {}),
      ...(state === "active" && track ? { progress: certProgress(data, p, track), domains: p.domains.map((d) => d.id) } : { domains: [] }),
    };
  };
  const capstone = (t: Trophy): TreeCert => {
    const parts = [...t.from, ...(t.anyOf ?? [])];
    const done = t.from.filter((id) => held.has(id)).length + (t.anyOf?.some((id) => held.has(id)) ? 1 : 0);
    return {
      id: t.id, name: t.name, capstone: true, domains: [],
      state: derived.has(t.id) ? "earned" : "not-started",
      depth: 1 + Math.max(0, ...parts.map((id) => order.get(id)?.depth ?? 0)),
      progress: { done, total: t.from.length + (t.anyOf ? 1 : 0) },
    };
  };

  const rank = (id: string) => order.get(id)?.order ?? Number.MAX_SAFE_INTEGER;
  return VENDORS.map((vendor) => {
    const certs = catalog.filter((p) => p.vendor === vendor).sort((a, b) => rank(a.id) - rank(b.id)).map(cert);
    for (const t of DERIVED.filter((t) => byId.get(t.from[0])?.vendor === vendor)) {
      const parts = new Set([...t.from, ...(t.anyOf ?? [])]);
      const last = certs.reduce((at, c, i) => (parts.has(c.id) ? i : at), certs.length - 1);
      certs.splice(last + 1, 0, capstone(t));
    }
    return { vendor, certs };
  });
}

export type DomainLeafState = "done" | "next" | "dim";

/**
 * An active cert's exam domains as leaves: done when every topic is at the target confidence, next for the domain
 * holding the top-ranked topic (Blueprint's red rows), dim otherwise.
 */
export function domainLeaves(data: AppData, pack: CertPack, track: CertTrack, today: Day): { id: string; name: string; done: number; total: number; state: DomainLeafState }[] {
  const top = rankSubtopics(data, pack, track, today).find((r) => currentConfidence(data, track.id, r.subtopicId) < track.targetConfidence);
  const topDomain = top && pack.subtopics.find((s) => s.id === top.subtopicId)?.domainId;
  return pack.domains.map((d) => {
    const subs = pack.subtopics.filter((s) => s.domainId === d.id);
    const done = subs.filter((s) => currentConfidence(data, track.id, s.id) >= track.targetConfidence).length;
    const state: DomainLeafState = done === subs.length ? "done" : d.id === topDomain ? "next" : "dim";
    return { id: d.id, name: d.name, done, total: subs.length, state };
  });
}
