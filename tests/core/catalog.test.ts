import { describe, expect, it } from "vitest";
import coursePackJson from "../fixtures/course-pack.json";
import { certCatalog, courseCatalog, matchesQuery } from "../../src/core/catalog";
import { listPacks } from "../../src/core/packs";
import { DERIVED, TROPHY_HOW } from "../../src/core/paths";
import { VENDORS, type CoursePack } from "../../src/core/types";
import { mkData } from "./fixtures";

const packs = listPacks();

describe("matchesQuery", () => {
  it("matches every word in any order, case ignored; empty matches all", () => {
    expect(matchesQuery("CCNP Security Core (SCOR) 350-701", "scor 350")).toBe(true);
    expect(matchesQuery("CCNP Security Core (SCOR) 350-701", "security enterprise")).toBe(false);
    expect(matchesQuery("anything", "  ")).toBe(true);
  });
});

describe("certCatalog", () => {
  it("groups certs by vendor in VENDORS order", () => {
    const groups = certCatalog(mkData(), packs);
    const order = groups.map((g) => g.vendor);
    expect(order).toEqual(VENDORS.filter((v) => order.includes(v)));
    for (const g of groups) for (const c of g.certs) expect(c.pack.vendor).toBe(g.vendor);
  });

  it("marks studying, earned and available certs", () => {
    // The fixture studies SCOR; earn CCNA.
    const data = mkData({ profile: { earned: [{ packId: "ccna-200-301" }], activeTrackIds: ["scor"], viewTrackId: "scor" } });
    const cisco = certCatalog(data, packs).find((g) => g.vendor === "Cisco")!;
    const state = (id: string) => cisco.certs.find((c) => c.pack.id === id)!.state;
    expect(state("scor-350-701")).toBe("studying");
    expect(state("ccna-200-301")).toBe("earned");
    expect(state("sise-300-715")).toBe("available");
  });

  it("puts CCNP Security under Cisco with how to earn it and its parts, SCOR first", () => {
    const data = mkData({ profile: { earned: [{ packId: "sise-300-715" }], activeTrackIds: ["scor"], viewTrackId: "scor" } });
    const cisco = certCatalog(data, packs).find((g) => g.vendor === "Cisco")!;
    const t = cisco.trophies.find((x) => x.trophy.id === "ccnp-security")!;
    expect(t.how).toBe("Pass SCOR and one concentration");
    expect(t.earned).toBe(false);
    expect(t.parts[0]).toMatchObject({ required: true, state: "studying" });
    expect(t.parts[0].pack.id).toBe("scor-350-701");
    expect(t.parts.find((p) => p.pack.id === "sise-300-715")).toMatchObject({ required: false, state: "earned" });
    expect(t.parts.filter((p) => p.required)).toHaveLength(1);
  });

  it("says how to earn every derived trophy", () => {
    for (const t of DERIVED) expect(TROPHY_HOW[t.id]).toBeTruthy();
  });

  it("calls a trophy earned once its parts are", () => {
    const data = mkData({ profile: { earned: [{ packId: "scor-350-701" }, { packId: "sise-300-715" }], activeTrackIds: [] } });
    const cisco = certCatalog(data, packs).find((g) => g.vendor === "Cisco")!;
    expect(cisco.trophies.find((x) => x.trophy.id === "ccnp-security")!.earned).toBe(true);
    expect(cisco.trophies.find((x) => x.trophy.id === "ccnp-enterprise")!.earned).toBe(false);
  });

  it("narrows by search, keeping a trophy when one of its parts matches", () => {
    const groups = certCatalog(mkData(), packs, "sise");
    expect(groups.map((g) => g.vendor)).toEqual(["Cisco"]);
    expect(groups[0].certs.map((c) => c.pack.id)).toEqual(["sise-300-715"]);
    expect(groups[0].trophies.map((t) => t.trophy.id)).toEqual(["ccnp-security"]);
    expect(certCatalog(mkData(), packs, "no such cert anywhere")).toEqual([]);
    // Words from different parts don't add up to a match.
    expect(certCatalog(mkData(), packs, "scor firewall")).toEqual([]);
  });
});

describe("courseCatalog", () => {
  const course = coursePackJson as CoursePack;

  it("groups courses and paths by platform and marks studying and finished courses", () => {
    const all = [...packs, course];
    const done = Object.fromEntries(course.subtopics.map((s) => [s.id, "2026-12-01"]));
    const data = mkData({ customPacks: [course], tracks: [{ id: "c", packId: course.id, targetConfidence: 4, chaptersDone: done }], profile: { earned: [], activeTrackIds: [] } });
    const groups = courseCatalog(data, all);
    for (const g of groups) for (const c of g.courses) expect(c.pack.platform).toBe(g.platform);
    const mine = groups.find((g) => g.platform === course.platform)!.courses.find((c) => c.pack.id === course.id)!;
    expect(mine.state).toBe("finished");
    const active = courseCatalog({ ...data, profile: { earned: [], activeTrackIds: ["c"], viewTrackId: "c" } }, all);
    expect(active.find((g) => g.platform === course.platform)!.courses.find((c) => c.pack.id === course.id)!.state).toBe("studying");
    expect(groups.some((g) => g.paths.length > 0)).toBe(true);
  });

  it("narrows by search", () => {
    const groups = courseCatalog(mkData(), packs, "python");
    expect(groups.length).toBeGreaterThan(0);
    for (const g of groups) for (const c of g.courses) expect(c.pack.name.toLowerCase()).toContain("python");
  });
});
