import { describe, expect, it } from "vitest";
import {
  DEFAULT_TEST_SIZE, explainMorePrompt, fillTemplate, practiceTestPrompt, QUIZ_TEMPLATES, quizPlan, quizTemplate, TEST_REPLY_FORMAT,
} from "../../src/core/aiContext";
import { defaultData, migrate, reducer } from "../../src/core/data";
import { loadPack } from "../../src/core/packs";
import {
  addStems, answer, back, clearAnswer, createSession, flaggedOnes, jump, MAX_STEMS, MAX_TEST_HISTORY, next, parseTestReply,
  quizEntries, recentStemsOf, score, sessionForEntry, sessionOf, shuffleChoices, submit, testHistoryOf, toggleFlag, unanswered,
  validateQuestions, wrongOnes,
} from "../../src/core/testSession";
import { isCoursePack, type CertTrack, type TestQuestion } from "../../src/core/types";
import { conf, mkData, pack, track, TRACK } from "./fixtures";

const T = "2026-12-11";
let idn = 0;
const newId = () => `id${++idn}`;
/** A random source that never moves anything (Fisher-Yates swaps i with i). */
const keep = () => 0.999999;

const mkQ = (subtopicId: string, answerIx: number, extra: Partial<TestQuestion> = {}): TestQuestion => ({
  id: newId(), subtopicId, q: `Question on ${subtopicId} #${idn}`, choices: ["a", "b", "c", "d"], answer: answerIx,
  explanation: "Because.", whyWrong: ["a wrong", "b wrong", "c wrong", "d wrong"].map((t, i) => (i === answerIx ? "" : t)), ...extra,
});

const session = (qs: TestQuestion[]) =>
  createSession({ id: "s1", trackId: TRACK, packId: pack.id, questions: qs, startedAt: "2026-12-11T10:00:00.000Z" });

describe("test session moves", () => {
  const s = session([mkQ("1.1", 0), mkQ("1.2", 1), mkQ("2.1", 2)]);
  it("starts at question 1 with nothing answered or flagged", () => {
    expect(s.index).toBe(0);
    expect(unanswered(s)).toEqual([0, 1, 2]);
    expect(flaggedOnes(s)).toEqual([]);
    expect(s.kind).toBe("quiz");
  });
  it("answers the shown question and ignores a bad choice", () => {
    const a = answer(s, 2);
    expect(a.chosen).toEqual([2, null, null]);
    expect(answer(s, 4)).toBe(s);
    expect(answer(s, -1)).toBe(s);
    expect(answer(s, 1.5)).toBe(s);
    expect(clearAnswer(a).chosen).toEqual([null, null, null]);
  });
  it("next, back and jump stay within the test", () => {
    expect(back(s).index).toBe(0);
    expect(next(next(next(s))).index).toBe(2);
    expect(jump(s, 1).index).toBe(1);
    expect(jump(s, 9).index).toBe(2);
    expect(jump(s, -3).index).toBe(0);
  });
  it("flags and unflags", () => {
    const f = toggleFlag(jump(s, 1));
    expect(flaggedOnes(f)).toEqual([1]);
    expect(flaggedOnes(toggleFlag(f))).toEqual([]);
  });
  it("submit freezes answers and flags and goes back to question 1", () => {
    const done = submit(jump(answer(s, 0), 2), "2026-12-11T10:07:00.000Z");
    expect(done.submittedAt).toBe("2026-12-11T10:07:00.000Z");
    expect(done.index).toBe(0);
    expect(answer(done, 1)).toBe(done);
    expect(toggleFlag(done)).toBe(done);
    expect(submit(done, "2026-12-12T00:00:00.000Z")).toBe(done);
    // The review steps through with the same moves.
    expect(next(done).index).toBe(1);
  });
});

describe("score", () => {
  // 1.1 and 1.2 are in domain 1, 2.1 in domain 2.
  let s = session([mkQ("1.1", 0), mkQ("1.1", 1), mkQ("1.2", 2), mkQ("2.1", 3)]);
  s = answer(s, 0, 0); // right
  s = answer(s, 0, 1); // wrong
  s = answer(s, 2, 2); // right
  // 2.1 left unanswered: counts as wrong
  s = submit(s, "2026-12-11T10:10:00.000Z");
  it("overall, per subtopic and per domain", () => {
    const r = score(s, pack);
    expect([r.correct, r.total, r.pct]).toEqual([2, 4, 50]);
    expect(r.bySubtopic).toEqual([
      { id: "1.1", correct: 1, total: 2, pct: 50 },
      { id: "1.2", correct: 1, total: 1, pct: 100 },
      { id: "2.1", correct: 0, total: 1, pct: 0 },
    ]);
    expect(r.byDomain).toEqual([
      { id: "1", correct: 2, total: 3, pct: 67 },
      { id: "2", correct: 0, total: 1, pct: 0 },
    ]);
  });
  it("wrong ones include unanswered", () => {
    expect(wrongOnes(s)).toEqual([1, 3]);
  });
  it("logs one quiz entry per topic, its score, minutes split to add up", () => {
    const es = quizEntries(s, pack, newId);
    expect(es.map((e) => [e.subtopicIds, e.score, e.type, e.trackId])).toEqual([
      [["1.1"], 50, "quiz", TRACK], [["1.2"], 100, "quiz", TRACK], [["2.1"], 0, "quiz", TRACK],
    ]);
    expect(es.reduce((a, e) => a + e.minutes, 0)).toBe(10);
    expect(es.map((e) => e.minutes)).toEqual([5, 3, 2]);
    // How many questions each score is from (readiness trusts more questions more).
    expect(es.map((e) => e.questions)).toEqual([2, 1, 1]);
    expect(es.every((e) => e.at === s.submittedAt)).toBe(true);
  });
  it("a test under a minute still logs one minute; nothing before submit", () => {
    const quick = submit(session([mkQ("1.1", 0)]), "2026-12-11T10:00:20.000Z");
    expect(quizEntries(quick, pack, newId).map((e) => e.minutes)).toEqual([1]);
    expect(quizEntries(session([mkQ("1.1", 0)]), pack, newId)).toEqual([]);
  });
});

describe("AI questions", () => {
  const good = {
    subtopicId: "1.1", q: "Which attack?", choices: ["Phishing", "DoS", "Rootkit", "MITM"], answer: 1,
    explanation: "A flood exhausts resources. That is a DoS.", whyWrong: { 0: "Phishing tricks people.", 2: "A rootkit hides.", 3: "MITM intercepts." },
    reference: { blueprintId: "1.1", subPoint: "DoS/DDoS" },
  };
  it("keeps a complete question, aligned whyWrong, right answer slot empty", () => {
    const { questions, dropped } = validateQuestions([good], pack, { newId, rand: keep });
    expect(dropped).toBe(0);
    expect(questions[0]).toMatchObject({ subtopicId: "1.1", answer: 1, choices: good.choices, reference: good.reference });
    expect(questions[0].whyWrong).toEqual(["Phishing tricks people.", "", "A rootkit hides.", "MITM intercepts."]);
  });
  it("accepts letters, an array of 3 and an array of 4 for whyWrong", () => {
    const letters = { ...good, answer: "B", whyWrong: { A: "x", C: "y", D: "z" } };
    const three = { ...good, q: "Q3", whyWrong: ["x", "y", "z"] };
    const four = { ...good, q: "Q4", whyWrong: ["x", "", "y", "z"] };
    const r = validateQuestions([letters, three, four], pack, { newId, rand: keep });
    expect(r.questions.map((q) => q.whyWrong)).toEqual([["x", "", "y", "z"], ["x", "", "y", "z"], ["x", "", "y", "z"]]);
  });
  it("drops incomplete questions", () => {
    const bad = [
      { ...good, choices: ["a", "b", "c"] },
      { ...good, choices: ["a", "b", "c", "d", "e"] },
      { ...good, choices: ["a", "b", "A", "d"] },
      { ...good, answer: 4 },
      { ...good, answer: "E" },
      { ...good, explanation: " " },
      { ...good, whyWrong: { 0: "x", 2: "y" } },
      { ...good, whyWrong: ["x", "y"] },
      { ...good, whyWrong: undefined },
      { ...good, subtopicId: "9.9" },
      { ...good, q: "" },
      "nonsense",
    ];
    expect(validateQuestions(bad, pack, { newId })).toEqual({ questions: [], dropped: bad.length });
  });
  it("drops a stem repeated in the reply and topics outside the plan", () => {
    const r = validateQuestions([good, { ...good, q: "which  ATTACK?" }, { ...good, q: "Other", subtopicId: "1.2" }], pack, { newId, allowed: ["1.1"] });
    expect(r.questions).toHaveLength(1);
    expect(r.dropped).toBe(2);
  });
  it("shuffling carries each whyWrong with its choice and moves the answer", () => {
    const q = mkQ("1.1", 0);
    // rand 0 swaps every slot with slot 0: order becomes [1, 2, 3, 0].
    const s = shuffleChoices(q, () => 0);
    expect(s.choices[s.answer]).toBe("a");
    expect(s.whyWrong[s.answer]).toBe("");
    s.choices.forEach((c, i) => { if (i !== s.answer) expect(s.whyWrong[i]).toBe(`${c} wrong`); });
    expect(s.answer).not.toBe(0);
  });
  it("the right answer lands on different letters", () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const qs = Array.from({ length: 40 }, (_, i) => ({ ...good, q: `Q${i}`, answer: 0, whyWrong: { 1: "x", 2: "y", 3: "z" } }));
    const letters = new Set(validateQuestions(qs, pack, { newId, rand }).questions.map((q) => q.answer));
    expect(letters.size).toBe(4);
  });
  it("parses a reply in prose or a fence, and reports an unusable one", () => {
    const r = parseTestReply("Here:\n```json\n" + JSON.stringify({ questions: [good] }) + "\n```", pack, { newId, rand: keep });
    expect("questions" in r && r.questions).toHaveLength(1);
    expect(parseTestReply("sorry", pack, { newId })).toHaveProperty("error");
    expect(parseTestReply(JSON.stringify({ questions: [{ ...good, answer: 9 }] }), pack, { newId })).toHaveProperty("error");
  });
});

describe("saved tests", () => {
  const done = () => {
    let s = session([mkQ("1.1", 0), mkQ("2.1", 1)]);
    s = answer(s, 1);
    return submit(s, "2026-12-11T10:05:00.000Z");
  };
  it("finishTest logs the entries, keeps the session for review and its stems", () => {
    const s = done();
    const es = quizEntries(s, pack, newId);
    const d = reducer(mkData(), { t: "finishTest", session: s, entries: es });
    expect(d.entries).toHaveLength(2);
    expect(d.testHistory[0].entryIds).toEqual(es.map((e) => e.id));
    expect(sessionForEntry(d.testHistory, es[1].id)?.id).toBe(s.id);
    expect(d.recentStems[TRACK]).toEqual(s.questions.map((q) => q.q));
    // Submitting the same session again changes nothing.
    expect(reducer(d, { t: "finishTest", session: s, entries: es })).toBe(d);
  });
  it("ignores a session that wasn't submitted", () => {
    const d = mkData();
    expect(reducer(d, { t: "finishTest", session: session([mkQ("1.1", 0)]), entries: [] })).toBe(d);
  });
  it("keeps only the last sessions and stems", () => {
    let d = mkData();
    for (let i = 0; i < MAX_TEST_HISTORY + 3; i++) d = reducer(d, { t: "finishTest", session: { ...done(), id: `s${i}` }, entries: [] });
    expect(d.testHistory).toHaveLength(MAX_TEST_HISTORY);
    expect(d.testHistory[0].id).toBe("s3");
    const many = Array.from({ length: MAX_STEMS + 5 }, (_, i) => `stem ${i}`);
    const s = done();
    const out = addStems(many, s);
    expect(out).toHaveLength(MAX_STEMS);
    expect(out.slice(-2)).toEqual(s.questions.map((q) => q.q));
    // A stem asked again moves to the end instead of repeating.
    expect(addStems([s.questions[0].q.toUpperCase(), "x"], s)).toEqual(["x", ...s.questions.map((q) => q.q)]);
  });
  it("old data.json loads with no tests; a saved session round-trips", () => {
    const old = JSON.parse(JSON.stringify({ ...mkData() })) as Record<string, unknown>;
    delete old.testHistory;
    delete old.recentStems;
    const m = migrate(old);
    expect(m.testHistory).toEqual([]);
    expect(m.recentStems).toEqual({});
    expect(m.settings.quizTemplates).toEqual({});
    const d = reducer(mkData(), { t: "finishTest", session: done(), entries: [] });
    expect(migrate(JSON.parse(JSON.stringify(d))).testHistory).toEqual(d.testHistory);
  });
  it("repairs saved sessions: drops bad questions and unsubmitted ones", () => {
    const s = done();
    const raw = { ...s, questions: [s.questions[0], { ...s.questions[1], choices: ["x"] }], chosen: [7, 1], flagged: "no" };
    expect(sessionOf(raw)).toMatchObject({ questions: [s.questions[0]], chosen: [null], flagged: [false] });
    expect(sessionOf({ ...s, questions: [] })).toBeUndefined();
    expect(testHistoryOf([{ ...s, submittedAt: undefined }, s, s, "x"])).toEqual([s]);
    expect(recentStemsOf({ a: ["x", 3, ""], b: "no" })).toEqual({ a: ["x"] });
    expect(recentStemsOf(null)).toEqual({});
  });
  it("prompt templates: blank ones fall back to the built-in, long ones are cut", () => {
    const d = reducer(defaultData(), { t: "setSettings", s: { quizTemplates: { cert: "Mine {topics}", course: "  " } } });
    expect(d.settings.quizTemplates).toEqual({ cert: "Mine {topics}" });
    expect(quizTemplate(d.settings, pack)).toBe("Mine {topics}");
    const course = loadPack("bootdev-learn-git");
    expect(quizTemplate(d.settings, course)).toBe(QUIZ_TEMPLATES.course);
    const long = reducer(defaultData(), { t: "setSettings", s: { quizTemplates: { cert: "x".repeat(20000) } } });
    expect(long.settings.quizTemplates.cert!.length).toBeLessThan(20000);
  });
});

describe("practice-test prompts", () => {
  it("mixed plan: the weakest topics, rank and domain weight, adding up to the count", () => {
    const data = mkData({ confidence: pack.subtopics.map((s) => conf("2026-12-01T10:00", s.id, 4)) });
    // Two weak topics: one in a heavy domain (2, 25%), one in a light one (4, 10%).
    data.confidence.push(conf("2026-12-02T10:00", "2.1", 0), conf("2026-12-02T10:00", "4.1", 1));
    const plan = quizPlan(data, pack, track, T, 10);
    expect(plan.reduce((a, p) => a + p.n, 0)).toBe(10);
    expect(plan).toHaveLength(5);
    expect(plan[0].subtopicId).toBe("2.1");
    expect(plan.every((p) => p.n >= 1)).toBe(true);
    expect(plan[0].n).toBeGreaterThanOrEqual(plan[plan.length - 1].n);
    for (const size of [5, 20]) expect(quizPlan(data, pack, track, T, size).reduce((a, p) => a + p.n, 0)).toBe(size);
    expect(quizPlan(data, pack, track, T).reduce((a, p) => a + p.n, 0)).toBe(DEFAULT_TEST_SIZE);
  });
  it("course plan: only chapters done and the next one", () => {
    const course = loadPack("bootdev-learn-git");
    if (!isCoursePack(course)) throw new Error("not a course");
    const [c1, c2, c3] = course.subtopics;
    const t: CertTrack = { id: "git", packId: course.id, targetConfidence: 4, chaptersDone: { [c1.id]: "2026-12-01" } };
    const plan = quizPlan(mkData({ tracks: [track, t] }), course, t, T, 10);
    expect(plan.map((p) => p.subtopicId).sort()).toEqual([c1.id, c2.id].sort());
    expect(plan.some((p) => p.subtopicId === c3.id)).toBe(false);
    expect(plan.reduce((a, p) => a + p.n, 0)).toBe(10);
  });
  it("prompt has the topics, levels, sub-points, recent stems to avoid and the reply format", () => {
    const data = mkData({ recentStems: { [TRACK]: ["OLD STEM ONE"], other: ["OTHER TRACK STEM"] } });
    const s = pack.subtopics.find((x) => x.details?.length) ?? pack.subtopics[0];
    const p = practiceTestPrompt(data, pack, track, T, [{ subtopicId: s.id, n: 3 }, { subtopicId: "1.1", n: 2 }]);
    expect(p).toContain("Write 5 exam-style");
    expect(p).toContain(`${s.id} "${s.text}"`);
    expect(p).toContain("confidence 0/5): 3 questions");
    for (const d of s.details ?? []) expect(p).toContain(d);
    expect(p).toContain("OLD STEM ONE");
    expect(p).not.toContain("OTHER TRACK STEM");
    expect(p.endsWith(TEST_REPLY_FORMAT)).toBe(true);
    expect(p).toContain("whyWrong");
  });
  it("a user template without placeholders still gets the topics and the format", () => {
    const data = mkData();
    data.settings = { ...data.settings, quizTemplates: { cert: "Ask {count} hard ones." } };
    const p = practiceTestPrompt(data, pack, track, T, [{ subtopicId: "1.1", n: 4 }]);
    expect(p).toContain("Ask 4 hard ones.");
    expect(p).toContain('1.1 "');
    expect(p.endsWith(TEST_REPLY_FORMAT)).toBe(true);
    expect(fillTemplate("{a} and {a}", { a: "x", topics: "", avoid: "" })).toBe("x and x");
  });
  it("explain more carries the question, choices, the right answer and the user's", () => {
    const q = mkQ("1.1", 2, { q: "Which one?", choices: ["w", "x", "y", "z"] });
    const p = explainMorePrompt(pack, q, 0);
    for (const l of ["Which one?", "A) w", "D) z", "Right answer: C", "Their answer: A", "why their answer doesn't"]) expect(p).toContain(l);
    expect(explainMorePrompt(pack, q, null)).toContain("none (left unanswered)");
  });
});
