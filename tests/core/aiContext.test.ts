import { describe, expect, it } from "vitest";
import { buildCoachContext, parseQuiz, quizPrompt } from "../../src/core/aiContext";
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

const q = { q: "Which?", choices: ["a", "b", "c", "d"], answer: 2, why: "because" };

describe("parseQuiz", () => {
  it("plain JSON", () => {
    expect(parseQuiz(JSON.stringify({ questions: [q] }))).toEqual({ questions: [q] });
  });
  it("fenced JSON with chatter", () => {
    expect(parseQuiz("Here you go:\n```json\n" + JSON.stringify({ questions: [q] }) + "\n```")).toEqual({ questions: [q] });
  });
  it("JSON wrapped in prose, with braces in the prose around it", () => {
    expect(parseQuiz(`Using the {summary} you sent:\n${JSON.stringify({ questions: [q] })}\nAsk if {anything} is unclear.`)).toEqual({ questions: [q] });
  });
  it("skips an earlier code fence that isn't the quiz", () => {
    expect(parseQuiz("Recall:\n```\nshow run\n```\n```json\n" + JSON.stringify({ questions: [q] }) + "\n```")).toEqual({ questions: [q] });
  });
  it("keeps backticks and braces inside a question's text", () => {
    const tricky = { ...q, why: 'run ```show ip``` then "}" closes it' };
    expect(parseQuiz("```json\n" + JSON.stringify({ questions: [tricky] }) + "\n```")).toEqual({ questions: [tricky] });
  });
  it("truncated JSON", () => {
    expect(parseQuiz('```json\n{"questions":[{"q":"Which?"')).toHaveProperty("error");
  });
  it("garbage", () => {
    expect(parseQuiz("sorry, I can't")).toHaveProperty("error");
  });
  it("answer out of range", () => {
    expect(parseQuiz(JSON.stringify({ questions: [{ ...q, answer: 7 }] }))).toHaveProperty("error");
  });
  it("empty questions", () => {
    expect(parseQuiz(JSON.stringify({ questions: [] }))).toHaveProperty("error");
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
  it("quiz prompt carries the pack, the objective and its details", () => {
    const s = sec.subtopics.find((x) => x.details?.length)!;
    const p = quizPrompt("CTX", sec, s.id);
    expect(p).toContain(`${sec.name} ${sec.examCode}`);
    expect(p).toContain(s.text);
    for (const d of s.details!) expect(p).toContain(d);
  });
  it("quiz prompt without details has no sub-points block", () => {
    expect(quizPrompt("CTX", pack, pack.subtopics[0].id)).not.toContain("sub-points");
  });
});
