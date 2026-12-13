import { describe, expect, it } from "vitest";
import { generateQuests, questDoneOn, questProgress } from "../../src/core/quests";
import { domainOf, loadPack } from "../../src/core/packs";
import { conf, entry, mkData, pack, track } from "./fixtures";

const T = "2026-12-11";

describe("quests", () => {
  it("generates 3 quests with two different domains", () => {
    const qs = generateQuests(mkData(), pack, track, T);
    expect(qs.map((q) => q.kind)).toEqual(["domain-minutes", "domain-lab", "raise-weak"]);
    expect(qs[0].domainId).toBeDefined();
    expect(qs[0].domainId).not.toBe(qs[1].domainId);
    expect(qs.every((q) => q.day === T)).toBe(true);
  });

  it("domain-minutes completes from entries and un-completes on delete", () => {
    const [q] = generateQuests(mkData(), pack, track, T);
    const sub = pack.subtopics.find((s) => s.domainId === q.domainId)!.id;
    const e = entry(`${T}T10:00`, "read", 30, { subtopicIds: [sub] });
    expect(questProgress(q, mkData({ entries: [e] }), pack).done).toBe(true);
    expect(questProgress(q, mkData(), pack).done).toBe(false);
    // other domains and other days don't count
    const other = pack.subtopics.find((s) => s.domainId !== q.domainId)!.id;
    const wrong = [entry(`${T}T10:00`, "read", 60, { subtopicIds: [other] }), entry("2026-12-10T10:00", "read", 60, { subtopicIds: [sub] })];
    expect(questProgress(q, mkData({ entries: wrong }), pack).done).toBe(false);
  });

  it("domain-lab needs 20 lab minutes in its domain", () => {
    const q = generateQuests(mkData(), pack, track, T)[1];
    const sub = pack.subtopics.find((s) => domainOf(pack, s.id) === q.domainId)!.id;
    expect(questProgress(q, mkData({ entries: [entry(`${T}T10:00`, "read", 60, { subtopicIds: [sub] })] }), pack).done).toBe(false);
    expect(questProgress(q, mkData({ entries: [entry(`${T}T10:00`, "lab", 20, { subtopicIds: [sub] })] }), pack).done).toBe(true);
  });

  it("raise-weak needs a raise from <=2 today on a topic studied today", () => {
    const q = generateQuests(mkData(), pack, track, T)[2];
    const base = [conf("2026-12-01T00:00", "1.1", 1), conf("2026-12-01T00:00", "1.2", 3)];
    const studied = [entry(`${T}T08:00`, "read", 20, { subtopicIds: ["1.1", "1.2"] })];
    expect(questProgress(q, mkData({ entries: studied, confidence: [...base, conf(`${T}T09:00`, "1.1", 3)] }), pack).done).toBe(true);
    expect(questProgress(q, mkData({ entries: studied, confidence: [...base, conf(`${T}T09:00`, "1.2", 4)] }), pack).done).toBe(false);
    expect(questProgress(q, mkData({ entries: studied, confidence: [...base, conf("2026-12-10T09:00", "1.1", 3)] }), pack).done).toBe(false);
  });

  it("raise-weak can't be farmed by re-rating without studying", () => {
    const q = generateQuests(mkData(), pack, track, T)[2];
    const d = mkData({ confidence: [conf(`${T}T09:00`, "1.1", 0), conf(`${T}T09:01`, "1.1", 1)] });
    expect(questProgress(q, d, pack).done).toBe(false);
  });

  it("only study quests make a streak day", () => {
    const d = mkData({ quests: generateQuests(mkData(), pack, track, T) });
    const sub = pack.subtopics.find((s) => s.domainId === d.quests[0].domainId)!.id;
    const withStudy = { ...d, entries: [entry(`${T}T10:00`, "read", 10, { subtopicIds: ["1.1"] })], confidence: [conf(`${T}T11:00`, "1.1", 3)] };
    expect(questDoneOn(withStudy)(T)).toBe(false); // raise-weak done but 10 min only
    const withQuest = { ...d, entries: [entry(`${T}T10:00`, "lab", 30, { subtopicIds: [sub] })] };
    expect(questDoneOn(withQuest)(T)).toBe(true);
  });

  it("only the quest's own track counts (subtopic ids repeat across certs)", () => {
    const other = { id: "other", packId: pack.id, targetConfidence: 4 };
    const [q, , weak] = generateQuests(mkData(), pack, track, T);
    expect(q.trackId).toBe(track.id);
    const sub = pack.subtopics.find((s) => s.domainId === q.domainId)!.id;
    const d = mkData({
      tracks: [track, other],
      entries: [entry(`${T}T10:00`, "lab", 60, { subtopicIds: [sub, "1.1"], trackId: "other" })],
      confidence: [conf("2026-12-01T00:00", "1.1", 1), conf(`${T}T11:00`, "1.1", 4, "other")],
    });
    expect(questProgress(q, d, pack).done).toBe(false);
    expect(questProgress(weak, d, pack).done).toBe(false);
  });
});

describe("quests on a non-SCOR track", () => {
  const sec = loadPack("secplus-sy0-801");
  const secTrack = { id: sec.id, packId: sec.id, targetConfidence: 4 as const };
  it("use the track's own pack domains and ids", () => {
    const qs = generateQuests(mkData({ tracks: [track, secTrack] }), sec, secTrack, T);
    expect(qs).toHaveLength(3);
    for (const q of qs) {
      expect(q.trackId).toBe(sec.id);
      expect(q.id).toContain(sec.id);
    }
    const doms = qs.filter((q) => q.domainId).map((q) => q.domainId!);
    for (const d of doms) expect(sec.domains.some((x) => x.id === d)).toBe(true);
    expect(qs[0].label).toContain(sec.domains.find((d) => d.id === qs[0].domainId)!.name);
  });
  it("a SCOR session does not progress a Security+ quest", () => {
    const [q] = generateQuests(mkData({ tracks: [track, secTrack] }), sec, secTrack, T);
    const sub = sec.subtopics.find((s) => s.domainId === q.domainId)!.id;
    const d = mkData({ tracks: [track, secTrack], entries: [entry(`${T}T10:00`, "read", 60, { subtopicIds: [sub] })] });
    expect(questProgress(q, d, sec).done).toBe(false);
  });
});
