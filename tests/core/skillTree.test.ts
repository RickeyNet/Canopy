import { describe, expect, it } from "vitest";
import coursePackJson from "../fixtures/course-pack.json";
import { defaultData, reducer, type Action } from "../../src/core/data";
import { listPacks } from "../../src/core/packs";
import {
  certBranches, certPathOrder, certProgress, degreeBranch, degreeLeafState, domainLeaves, layoutSkillTree, moveInTree, skillBranches,
  skillMinutes, TREE,
  type CertBranch, type TreeNode,
} from "../../src/core/skillTree";
import { isCertPack, SKILLS, VENDORS, type AppData, type CoursePack } from "../../src/core/types";
import { conf, entry, mkData, pack as scor, track as scorTrack, TRACK } from "./fixtures";

const T = "2026-12-12";
const course = coursePackJson as CoursePack;
/** A second course that teaches two skills. */
const web: CoursePack = {
  ...structuredClone(course), id: "web-course", name: "Web course", skills: ["html", "css"],
  subtopics: Array.from({ length: 30 }, (_, i) => ({ id: `w${i + 1}`, domainId: "1", text: `Module ${i + 1}` })),
};
const data = (): AppData => mkData({
  customPacks: [structuredClone(course), structuredClone(web)],
  tracks: [
    scorTrack,
    { id: course.id, packId: course.id, targetConfidence: 4, chaptersDone: {} },
    { id: web.id, packId: web.id, targetConfidence: 4, chaptersDone: {} },
  ],
});

const byId = (nodes: TreeNode[], id: string) => nodes.find((n) => n.id === id)!;

describe("skillBranches", () => {
  it("has a branch for every skill, a bough per course on it, and no certs", () => {
    const branches = skillBranches(data());
    expect(branches.map((b) => b.skill)).toEqual(SKILLS);
    const names = Object.fromEntries(branches.map((b) => [b.skill, b.boughs.map((x) => x.trackId)]));
    expect(names).toEqual({ python: [course.id], go: [], typescript: [], javascript: [], react: [], html: [web.id], css: [web.id] });
  });

  it("adds up a skill's minutes over its courses, counting a two-skill course for both", () => {
    const d = data();
    const at = "2026-12-10T10:00:00.000Z";
    d.entries = [
      entry(at, "lab", 30, { trackId: course.id }),
      entry(at, "lab", 15, { trackId: course.id, backfill: true }),
      entry(at, "video", 20, { trackId: web.id }),
      entry(at, "lab", 90),
    ];
    expect(skillMinutes(d)).toMatchObject({ python: 45, html: 20, css: 20, go: 0 });
  });
});

describe("layoutSkillTree", () => {
  const layout = (d: AppData, width = 640) => layoutSkillTree(skillBranches(d), width);

  it("keeps every position when a chapter is ticked and unticked", () => {
    const d = data();
    const before = layout(d);
    const ticked = reducer(d, { t: "tickChapter", trackId: course.id, chapterId: "c1", done: true, on: T });
    expect(ticked.tracks.find((t) => t.id === course.id)?.chaptersDone).toEqual({ c1: T });
    expect(layout(ticked)).toEqual(before);
    expect(layout(reducer(ticked, { t: "tickChapter", trackId: course.id, chapterId: "c1", done: false, on: T }))).toEqual(before);
  });

  it("draws a two-skill course on both branches, each with its own nodes", () => {
    const { nodes } = layout(data());
    for (const skill of ["html", "css"]) {
      expect(nodes.filter((n) => n.skill === skill && n.kind === "leaf")).toHaveLength(30);
      expect(byId(nodes, `${skill}|${web.id}`).kind).toBe("bough");
    }
    expect(new Set(nodes.map((n) => n.id)).size).toBe(nodes.length);
  });

  it("gives a skill with no course a sapling", () => {
    const { nodes } = layout(data());
    expect(nodes.filter((n) => n.kind === "sapling").map((n) => n.skill)).toEqual(["go", "typescript", "javascript", "react"]);
  });

  it("wraps leaves inside the width without overlaps, at any width", () => {
    for (const width of [320, 640, 1000]) {
      const l = layout(data(), width);
      const solid = l.nodes.filter((n) => n.kind === "leaf");
      for (const n of l.nodes) {
        expect(n.x + n.width).toBeLessThanOrEqual(width);
        expect(n.y + n.height).toBeLessThanOrEqual(l.height);
      }
      expect(new Set(solid.map((n) => `${n.x},${n.y}`)).size).toBe(solid.length);
    }
    const perRow = Math.floor((320 - TREE.leafX) / TREE.leaf);
    const { nodes } = layout(data(), 320);
    const first = byId(nodes, `html|${web.id}|w1`);
    expect(byId(nodes, `html|${web.id}|w${perRow + 1}`)).toMatchObject({ x: first.x, y: first.y + TREE.leaf, row: first.row + 1 });
  });
});

describe("moveInTree", () => {
  const { nodes } = layoutSkillTree(skillBranches(data()), 320);
  const leaf = (n: number) => `html|${web.id}|w${n}`;
  const perRow = Math.floor((320 - TREE.leafX) / TREE.leaf);

  it("walks the reading order with Left and Right and stops at the ends", () => {
    expect(moveInTree(nodes, "python", "ArrowRight")).toBe(`python|${course.id}`);
    expect(moveInTree(nodes, "python", "ArrowLeft")).toBe("python");
    expect(moveInTree(nodes, "python", "End")).toBe(nodes[nodes.length - 1].id);
    expect(moveInTree(nodes, nodes[nodes.length - 1].id, "Home")).toBe("python");
  });

  it("moves between rows with Up and Down, keeping the column", () => {
    expect(moveInTree(nodes, leaf(3), "ArrowDown")).toBe(leaf(3 + perRow));
    expect(moveInTree(nodes, leaf(3 + perRow), "ArrowUp")).toBe(leaf(3));
    expect(moveInTree(nodes, leaf(3), "ArrowUp")).toBe(`html|${web.id}`);
  });

  it("jumps between skills with PageUp and PageDown and ignores other keys", () => {
    expect(moveInTree(nodes, leaf(3), "PageUp")).toBe("html");
    expect(moveInTree(nodes, "html", "PageUp")).toBe("react");
    expect(moveInTree(nodes, leaf(3), "PageDown")).toBe("css");
    expect(moveInTree(nodes, leaf(3), "Enter")).toBeUndefined();
  });
});

describe("certBranches", () => {
  const certs = (d: AppData, vendor: string) => certBranches(d).find((b) => b.vendor === vendor)!.certs;
  const ids = (d: AppData, vendor: string) => certs(d, vendor).map((c) => c.id);
  const cert = (d: AppData, id: string) => certBranches(d).flatMap((b) => b.certs).find((c) => c.id === id)!;
  const earn = (d: AppData, ...packIds: string[]) => ({ ...d, profile: { ...d.profile, earned: packIds.map((packId) => ({ packId })) } });

  it("has a branch per vendor in VENDORS order, with every catalog cert once under its own vendor", () => {
    const branches = certBranches(data());
    expect(branches.map((b) => b.vendor)).toEqual(VENDORS);
    const catalog = listPacks().filter(isCertPack);
    const placed = branches.flatMap((b) => b.certs.filter((c) => !c.capstone).map((c) => `${b.vendor}|${c.id}`));
    expect(placed.sort()).toEqual(catalog.map((p) => `${p.vendor}|${p.id}`).sort());
  });

  it("orders each vendor's certs along the paths, with derived trophies as capstones after their parts", () => {
    const d = data();
    const comptia = ids(d, "CompTIA");
    const before = (list: string[], a: string, b: string) => expect(list.indexOf(a)).toBeLessThan(list.indexOf(b));
    before(comptia, "aplus-220-1201", "netplus-n10-009");
    before(comptia, "netplus-n10-009", "cysa-cs0-004");
    before(comptia, "cysa-cs0-004", "securityx-cas-005");
    expect(comptia.slice(0, 4)).toEqual(["aplus-220-1201", "aplus-220-1202", "comptia-a-plus", "netplus-n10-009"]);
    const cisco = ids(d, "Cisco");
    expect(cisco).toEqual([
      "ccna-200-301", "scor-350-701", "sncf-300-710", "sise-300-715", "ssca-300-740", "sdsi-300-745", "ccnp-security", "encor-350-401",
      "enarsi-300-410", "ensdwi-300-415", "ensld-300-420", "enauto-300-435", "encc-300-440", "enna-300-445", "ccnp-enterprise", "ccnaauto-200-901",
    ]);
    expect(cert(d, "ccna-200-301").depth).toBe(0);
    expect(cert(d, "scor-350-701").depth).toBe(1);
    expect(cert(d, "sise-300-715").depth).toBe(2);
    expect(cert(d, "ccnp-security")).toMatchObject({ capstone: true, depth: 3 });
    expect(cert(d, "enarsi-300-410").depth).toBe(2);
    expect(cert(d, "ccnp-enterprise")).toMatchObject({ capstone: true, depth: 3 });
  });

  it("orders depth-first: SCOR, then its concentrations, then ENCOR and its concentrations", () => {
    const order = certPathOrder([]);
    const at = (id: string) => order.get(id)!.order;
    const seq = ["ccna-200-301", "scor-350-701", "sncf-300-710", "sise-300-715", "ssca-300-740", "sdsi-300-745", "encor-350-401", "enarsi-300-410", "ensdwi-300-415",
      "ensld-300-420", "enauto-300-435", "encc-300-440", "enna-300-445"];
    for (let i = 1; i < seq.length; i++) expect(at(seq[i])).toBe(at(seq[i - 1]) + 1);
    // Depth stays the fewest steps from a starting cert; a starting cert another one leads to stays a root.
    expect(order.get("scor-350-701")!.depth).toBe(1);
    expect(order.get("sise-300-715")!.depth).toBe(2);
    expect(order.get("ccnaauto-200-901")).toMatchObject({ depth: 0 });
    expect(at("ccnaauto-200-901")).toBeGreaterThan(at("enna-300-445"));
    // Each cert once, under the last of its nearest predecessors: Network+ after both A+ cores, an Architect after
    // all its track's Specialists.
    expect(at("netplus-n10-009")).toBe(at("aplus-220-1202") + 1);
    expect(at("panw-netsec-architect")).toBe(at("panw-sse-engineer") + 1);
  });

  it("walks from starting certs first, then from certs no path reaches", () => {
    const order = certPathOrder(["zz-unlisted", "ccna-200-301"]);
    expect(order.get("aplus-220-1201")).toEqual({ order: 0, depth: 0 });
    expect(order.get("zz-unlisted")).toMatchObject({ depth: 0 });
    expect(order.get("zz-unlisted")!.order).toBeGreaterThan(order.get("htb-cdep")!.order);
  });

  it("marks certs earned, active, suggested or not started, earned first", () => {
    const d = data();
    expect(cert(d, "scor-350-701")).toMatchObject({ state: "active", trackId: TRACK, progress: { done: 0, total: scor.subtopics.length } });
    expect(cert(d, "scor-350-701").domains).toEqual(scor.domains.map((x) => x.id));
    expect(cert(d, "ccna-200-301")).toMatchObject({ state: "suggested", domains: [] });
    expect(cert(d, "encor-350-401").state).toBe("not-started");

    const ccna = earn(d, "ccna-200-301");
    expect(cert(ccna, "ccna-200-301").state).toBe("earned");
    expect(cert(ccna, "encor-350-401").state).toBe("suggested");
    expect(cert(ccna, "scor-350-701").state).toBe("active");
    // A paused track is not active: the cert keeps its track but shows no domains.
    const paused = { ...d, profile: { ...d.profile, activeTrackIds: [], viewTrackId: undefined } };
    expect(cert(paused, "scor-350-701")).toMatchObject({ trackId: TRACK, domains: [] });
    expect(cert(paused, "scor-350-701").state).not.toBe("active");
    expect(cert(earn(d, "scor-350-701"), "scor-350-701")).toMatchObject({ state: "earned", domains: [] });
  });

  it("earns a capstone only once all its parts are earned, counting the parts", () => {
    const one = earn(data(), "scor-350-701");
    expect(cert(one, "ccnp-security")).toMatchObject({ state: "not-started", progress: { done: 1, total: 2 } });
    expect(cert(earn(data(), "scor-350-701", "sise-300-715"), "ccnp-security")).toMatchObject({ state: "earned", progress: { done: 2, total: 2 } });
    expect(cert(earn(data(), "aplus-220-1201", "aplus-220-1202"), "comptia-a-plus").state).toBe("earned");
  });

  it("measures progress as topics at the target confidence, and lights domains done and next", () => {
    const d = data();
    const first = scor.domains[0].id;
    const firstTopics = scor.subtopics.filter((s) => s.domainId === first);
    d.confidence = [
      ...firstTopics.map((s) => conf("2026-12-01T10:00:00.000Z", s.id, 4)),
      conf("2026-12-01T10:00:00.000Z", scor.subtopics.find((s) => s.domainId !== first)!.id, 3),
    ];
    expect(certProgress(d, scor, scorTrack)).toEqual({ done: firstTopics.length, total: scor.subtopics.length });
    const leaves = domainLeaves(d, scor, scorTrack, T);
    expect(leaves.map((l) => l.id)).toEqual(scor.domains.map((x) => x.id));
    expect(leaves[0]).toMatchObject({ state: "done", done: firstTopics.length, total: firstTopics.length });
    expect(leaves.filter((l) => l.state === "next")).toHaveLength(1);
    expect(leaves.find((l) => l.state === "next")!.id).not.toBe(first);
  });
});

describe("layoutSkillTree with certs", () => {
  const layout = (d: AppData, width = 640, certs: CertBranch[] = certBranches(d)) => layoutSkillTree(skillBranches(d), width, certs);

  it("leaves the course part unchanged and adds vendor branches after it", () => {
    const d = data();
    const courses = layoutSkillTree(skillBranches(d), 640);
    const { nodes } = layout(d);
    expect(nodes.slice(0, courses.nodes.length)).toEqual(courses.nodes);
    expect(nodes.filter((n) => n.kind === "branch" && n.vendor).map((n) => n.vendor)).toEqual(VENDORS);
    expect(new Set(nodes.map((n) => n.id)).size).toBe(nodes.length);
  });

  it("gives only active certs domain leaves, and indents certs by their path depth", () => {
    const { nodes } = layout(data());
    const domains = nodes.filter((n) => n.kind === "domain");
    expect(new Set(domains.map((n) => n.certId))).toEqual(new Set(["scor-350-701"]));
    expect(domains).toHaveLength(scor.domains.length);
    const at = (id: string) => byId(nodes, `cert:Cisco|${id}`);
    expect(at("ccna-200-301").x).toBe(TREE.leafX);
    expect(at("scor-350-701").x).toBe(TREE.leafX + TREE.indent);
    expect(at("ccnp-security").x).toBe(TREE.leafX + 3 * TREE.indent);
  });

  it("keeps every node inside the width without overlapping leaves, at any width", () => {
    for (const width of [320, 640, 1000]) {
      const l = layout(data(), width);
      for (const n of l.nodes) {
        expect(n.x + n.width).toBeLessThanOrEqual(width);
        expect(n.y + n.height).toBeLessThanOrEqual(l.height);
      }
      const leaves = l.nodes.filter((n) => n.kind === "leaf" || n.kind === "domain");
      expect(new Set(leaves.map((n) => `${n.x},${n.y}`)).size).toBe(leaves.length);
    }
  });

  it("moves with the arrows into and between vendor branches", () => {
    const { nodes } = layout(data(), 640);
    expect(moveInTree(nodes, "css", "PageDown")).toBe("cert:CompTIA");
    expect(moveInTree(nodes, "cert:CompTIA", "PageDown")).toBe("cert:Cisco");
    expect(moveInTree(nodes, "cert:Cisco", "ArrowRight")).toBe("cert:Cisco|ccna-200-301");
    const scorNode = "cert:Cisco|scor-350-701";
    const firstDomain = `${scorNode}|${scor.domains[0].id}`;
    expect(moveInTree(nodes, scorNode, "ArrowDown")).toBe(firstDomain);
    expect(moveInTree(nodes, firstDomain, "PageUp")).toBe("cert:Cisco");
  });
});

describe("the degree branch", () => {
  const withDegree = () => [
    { t: "startDegree", packId: "wgu-bscsia", courses: { C458: { status: "passed", on: "2026-11-20" }, D685: { status: "transferred" } } },
  ].reduce((d, a) => reducer(d, a as Action), defaultData());
  it("is the pursued degree: a bough per area of study, a leaf per course, after every other branch", () => {
    expect(degreeBranch(defaultData())).toBeUndefined();
    const d = withDegree();
    const b = degreeBranch(d)!;
    expect(b.name).toBe("Bachelor of Science, Cybersecurity and Information Assurance");
    expect(b.areas[0]).toEqual({ area: "General Education", courses: ["C458", "D270", "D333", "C955", "C683", "C957", "D265", "D268", "C963"] });
    expect(b.areas.reduce((n, a) => n + a.courses.length, 0)).toBe(37);
    const plain = layoutSkillTree(skillBranches(d), 640, certBranches(d));
    const { nodes } = layoutSkillTree(skillBranches(d), 640, certBranches(d), b);
    // Nothing before it moves.
    expect(nodes.slice(0, plain.nodes.length)).toEqual(plain.nodes);
    const own = nodes.slice(plain.nodes.length);
    expect(own[0]).toMatchObject({ kind: "branch", skill: "degree:wgu-bscsia", degreeTrackId: "wgu-bscsia" });
    expect(own.filter((n) => n.kind === "bough")).toHaveLength(b.areas.length);
    expect(own.filter((n) => n.kind === "leaf").map((n) => n.courseCode)).toHaveLength(37);
    // Arrow keys reach it: Page Down from the last cert branch lands on the degree.
    const lastHead = plain.nodes.filter((n) => n.kind === "branch").pop()!;
    expect(moveInTree(nodes, lastHead.id, "PageDown")).toBe("degree:wgu-bscsia");
  });
  it("lights done courses and the next one", () => {
    const d = withDegree();
    expect(degreeLeafState(d, "C458", "2026-12-13")).toBe("done");
    expect(degreeLeafState(d, "D685", "2026-12-13")).toBe("done");
    expect(degreeLeafState(d, "D270", "2026-12-13")).toBe("next");
    expect(degreeLeafState(d, "D333", "2026-12-13")).toBe("dim");
  });
});
