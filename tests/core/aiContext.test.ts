import { describe, expect, it } from "vitest";
import { buildCoachContext, practiceTestPrompt } from "../../src/core/aiContext";
import { loadPack } from "../../src/core/packs";
import type { CertTrack } from "../../src/core/types";
import { entry, mkData, pack, track } from "./fixtures";

const T = "2026-12-11";
const withNote = (include: boolean) =>
  mkData({
    tracks: [{ id: "scor", packId: pack.id, targetConfidence: 4, examDate: "2026-12-26" }],
    entries: [entry("2026-12-10T10:00", "lab", 45, { subtopicIds: ["2.8"], note: "SECRET-NOTE-123" })],
    settings: { ...mkData().settings, aiIncludeNotes: include },
  });

describe("buildCoachContext", () => {
  it("includes every domain and days to exam", () => {
    const c = buildCoachContext(withNote(false), pack, { ...track, examDate: "2026-12-26" }, T);
    for (const d of pack.domains) expect(c).toContain(d.name);
    expect(c).toContain("Days to exam: 15");
    expect(c).toContain("lab 45min [2.8]");
  });
  it("excludes notes unless enabled", () => {
    expect(buildCoachContext(withNote(false), pack, { ...track, examDate: "2026-12-26" }, T)).not.toContain("SECRET-NOTE-123");
    expect(buildCoachContext(withNote(true), pack, track, T)).toContain("SECRET-NOTE-123");
  });
});

describe("non-SCOR pack (Security+)", () => {
  const sec = loadPack("secplus-sy0-801");
  const secTrack: CertTrack = { id: sec.id, packId: sec.id, targetConfidence: 4, examDate: "2026-12-26" };
  const data = mkData({
    profile: { earned: [], activeTrackIds: [sec.id], viewTrackId: sec.id },
    tracks: [track, secTrack],
    entries: [
      entry("2026-12-10T10:00", "lab", 45, { subtopicIds: ["2.6"], note: "x" }),
      { ...entry("2026-12-10T11:00", "read", 20, { subtopicIds: ["1.1"] }), trackId: sec.id },
    ],
  });
  it("coach context names the pack and every domain, none of SCOR's", () => {
    const c = buildCoachContext(data, sec, secTrack, T);
    expect(c).toContain(`${sec.name} ${sec.examCode} (blueprint v${sec.blueprintVersion})`);
    for (const d of sec.domains) expect(c).toContain(d.name);
    expect(c).not.toContain(pack.examCode);
    expect(c).toContain("read 20min [1.1]");
    expect(c).not.toContain("lab 45min");
  });
  it("practice-test prompt carries the pack, the topic and its sub-points", () => {
    const s = sec.subtopics.find((x) => x.details?.length)!;
    const p = practiceTestPrompt(data, sec, secTrack, T, [{ subtopicId: s.id, n: 5 }]);
    expect(p).toContain(`${sec.name} ${sec.examCode}`);
    expect(p).toContain(s.text);
    for (const d of s.details!) expect(p).toContain(d);
  });
});
