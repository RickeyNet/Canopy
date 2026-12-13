import { describe, expect, it } from "vitest";
import { defaultData, migrate, reducer } from "../../src/core/data";
import { findPack, listPacks, loadPack, packDeleteBlock, packOfTrack, readPackFile, validatePack } from "../../src/core/packs";
import type { AppData, CertPack } from "../../src/core/types";

/** An exported SCOR pack with its id and name changed. */
const custom = (over: Partial<CertPack> = {}): CertPack => ({
  ...structuredClone(loadPack("scor-350-701")), id: "my-scor", name: "My SCOR", ...over,
});
const text = (p: unknown) => JSON.stringify(p);
const errorsOf = (p: unknown, have: CertPack[] = []) => {
  const r = readPackFile(text(p), have);
  return r.pack ? [] : r.errors;
};
const withCustom = (): AppData => reducer(defaultData(), { t: "addPack", pack: custom() });

describe("pack import validation", () => {
  it("accepts an exported pack with a new id and name, byte order mark or not", () => {
    expect(readPackFile(text(custom()), []).pack).toEqual(custom());
    expect(readPackFile("﻿" + text(custom()), []).pack).toEqual(custom());
  });

  it("keeps only known fields", () => {
    const r = readPackFile(text({ ...custom(), extra: 1 }), []);
    expect(r.pack && "extra" in r.pack).toBe(false);
  });

  it("rejects bad weights", () => {
    const p = custom();
    p.domains[0].weight += 5;
    expect(errorsOf(p)).toContain("domain weights sum to 105, expected 100");
    p.domains[0].weight = -5;
    expect(errorsOf(p).join()).toMatch(/domain 1: weight must be a number above 0/);
  });

  it("rejects duplicate domain and topic ids", () => {
    const p = custom();
    p.subtopics[1].id = p.subtopics[0].id;
    expect(errorsOf(p)).toContain(`duplicate subtopic id ${p.subtopics[0].id}`);
    const q = custom();
    q.domains[1].id = q.domains[0].id;
    expect(errorsOf(q)).toContain(`duplicate domain id ${q.domains[0].id}`);
  });

  it("shows an id clash together with the weight and duplicate errors", () => {
    const p = custom({ id: "scor-350-701" });
    p.domains[0].weight += 5;
    p.subtopics[1].id = p.subtopics[0].id;
    const errors = errorsOf(p);
    expect(errors).toHaveLength(3);
    expect(errors.join()).toMatch(/built-in pack.*sum to 105.*duplicate subtopic/);
  });

  it("rejects a bundled id", () => {
    expect(errorsOf(custom({ id: "scor-350-701" })).join()).toMatch(/built-in pack/);
  });

  it("rejects the id of a custom pack already imported", () => {
    expect(errorsOf(custom(), [custom()]).join()).toMatch(/already imported/);
  });

  it("reports every problem at once, in words, without throwing", () => {
    const errors = errorsOf({ id: "scor-350-701", domains: "x", subtopics: [null], scoreScale: "a" });
    expect(errors.length).toBeGreaterThan(5);
    expect(errors.join()).toMatch(/built-in pack/);
    for (const junk of [null, 3, "x", [], {}]) expect(errorsOf(junk).length).toBeGreaterThan(0);
    const bad = readPackFile("not json", []);
    expect(bad.pack).toBeUndefined();
    expect(!bad.pack && bad.errors[0]).toMatch(/not valid JSON/);
  });

  it("rejects ids that are not plain, and bad suggested sources", () => {
    expect(errorsOf(custom({ id: "__more" })).join()).toMatch(/id may only use/);
    const src = { name: "A", kind: "course" as const, url: "https://example.com" };
    expect(errorsOf(custom({ suggestedSources: [src, src] })).join()).toMatch(/listed twice/);
    expect(errorsOf(custom({ suggestedSources: [{ ...src, kind: "tv" as never }] })).join()).toMatch(/kind/);
  });

  it("every bundled pack passes the import checks apart from its id", () => {
    for (const p of listPacks()) {
      const r = readPackFile(text({ ...p, id: `copy-${p.id}` }), []);
      expect(r.pack ? [] : r.errors, p.id).toEqual([]);
    }
  });
});

describe("custom packs in saved data", () => {
  it("old data has none", () => {
    expect(defaultData().customPacks).toEqual([]);
    expect(migrate({ schemaVersion: 3 }).customPacks).toEqual([]);
    expect(migrate({ schemaVersion: 1 }).customPacks).toEqual([]);
  });

  it("are listed and found beside the bundled ones", () => {
    const d = withCustom();
    expect(listPacks(d.customPacks).map((p) => p.id)).toContain("my-scor");
    expect(loadPack("my-scor", d.customPacks).name).toBe("My SCOR");
    expect(findPack("constructor", d.customPacks)).toBeUndefined();
    expect(validatePack(loadPack("my-scor", d.customPacks))).toEqual([]);
  });

  it("are not added twice or over a bundled id", () => {
    const d = withCustom();
    expect(reducer(d, { t: "addPack", pack: custom() })).toBe(d);
    expect(reducer(d, { t: "addPack", pack: custom({ id: "scor-350-701" }) })).toBe(d);
  });

  it("work as a goal and survive a reload with their track and trophy", () => {
    let d = reducer(withCustom(), { t: "setActiveGoal", packId: "my-scor" });
    d = reducer(d, { t: "ensureQuests", today: "2026-12-12", trackId: "my-scor" });
    d = reducer(d, { t: "addSourceFromSuggestion", trackId: "my-scor", name: custom().suggestedSources![0].name });
    d = reducer(d, { t: "setEarned", packId: "my-scor", earned: true });
    expect(packOfTrack(d, "my-scor")?.name).toBe("My SCOR");
    expect(d.quests.length).toBeGreaterThan(0);
    expect(d.sources).toHaveLength(1);
    const back = migrate(JSON.parse(JSON.stringify(d)));
    expect(back).toEqual(d);
  });

  it("drops a saved pack that is broken or takes a bundled id", () => {
    const d = migrate({ schemaVersion: 3, customPacks: [custom(), custom(), custom({ id: "scor-350-701" }), { id: "x" }, 4] });
    expect(d.customPacks.map((p) => p.id)).toEqual(["my-scor"]);
  });
});

describe("deleting a custom pack", () => {
  it("is allowed when nothing uses it", () => {
    const d = withCustom();
    expect(packDeleteBlock(d, "my-scor")).toBeNull();
    expect(reducer(d, { t: "deletePack", id: "my-scor" }).customPacks).toEqual([]);
  });

  it("is refused while a track uses it, naming the track", () => {
    const d = reducer(withCustom(), { t: "setActiveGoal", packId: "my-scor" });
    expect(packDeleteBlock(d, "my-scor")).toMatch(/study track "My SCOR"/);
    expect(reducer(d, { t: "deletePack", id: "my-scor" })).toBe(d);
  });

  it("is refused while marked as earned", () => {
    const d = reducer(withCustom(), { t: "setEarned", packId: "my-scor", earned: true });
    expect(packDeleteBlock(d, "my-scor")).toMatch(/earned/);
    expect(reducer(d, { t: "deletePack", id: "my-scor" })).toBe(d);
  });

  it("is refused for a bundled pack", () => {
    expect(packDeleteBlock(defaultData(), "scor-350-701")).toMatch(/built in/);
  });
});
