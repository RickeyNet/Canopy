import { describe, expect, it } from "vitest";
import { celebrationFor, SHOWS } from "../../src/core/celebrate";
import { defaultData, migrate, reducer, type Action } from "../../src/core/data";
import { loadPack } from "../../src/core/packs";
import type { AppData, LogEntry } from "../../src/core/types";

const SINCE = "2026-12-12T09:00:00.000Z";
const NOW = "2026-12-12T10:00:00.000Z";
const DAY = "2026-12-12";

const run = (d: AppData, ...as: Action[]) => as.reduce(reducer, d);
const fire = (d: AppData, a: Action) => celebrationFor(d, a, reducer(d, a), SINCE);

const base = run(defaultData(), { t: "startCert", packId: "scor-350-701" }, { t: "startCourse", packId: "mimo-learn-python", on: DAY });
const cert = base.tracks.find((t) => t.packId === "scor-350-701")!;
const course = base.tracks.find((t) => t.packId !== "scor-350-701")!;
const chapter = loadPack("mimo-learn-python").subtopics[0].id;
const entry: LogEntry = { id: "e1", at: NOW, trackId: cert.id, type: "read", minutes: 10, subtopicIds: ["1.1"] };

describe("celebrationFor", () => {
  it("celebrates a logged session, but not an edit, delete, load or undo", () => {
    expect(fire(base, { t: "addEntry", e: entry })).toBe("session");
    const logged = run(base, { t: "addEntry", e: entry });
    expect(fire(logged, { t: "editEntry", e: { ...entry, minutes: 500 } })).toBeNull();
    expect(fire(logged, { t: "deleteEntry", id: "e1" })).toBeNull();
    expect(fire(base, { t: "replaceAll", data: logged })).toBeNull();
  });

  it("celebrates a chapter tick and a passed cert, not an untick", () => {
    const tick: Action = { t: "tickChapter", trackId: course.id, chapterId: chapter, done: true, on: DAY };
    expect(fire(base, tick)).toBe("chapter");
    expect(fire(run(base, tick), tick)).toBeNull();
    expect(fire(run(base, tick), { ...tick, done: false })).toBeNull();
    expect(fire(base, { t: "markGoalPassed", on: DAY, trackId: cert.id })).toBe("passed");
    expect(Math.max(...Object.values(SHOWS).map((s) => s.bursts))).toBe(SHOWS.passed.bursts);
  });

  it("celebrates a degree course moving to passed, not a new day on a passed one or another status", () => {
    const d = run(defaultData(), { t: "startDegree", packId: "wgu-bscsia" });
    const pass: Action = { t: "setDegreeCourse", trackId: "wgu-bscsia", code: "D325", state: { status: "passed", on: DAY } };
    expect(fire(d, pass)).toBe("passed");
    expect(fire(run(d, pass), { ...pass, state: { status: "passed", on: "2026-12-01" } } as Action)).toBeNull();
    expect(fire(d, { ...pass, state: { status: "in-progress" } } as Action)).toBeNull();
    expect(fire(d, { ...pass, code: "NOPE" } as Action)).toBeNull();
  });
  it("celebrates each procedure step, bigger for the last, not an uncheck", () => {
    const d = run(base, {
      t: "addProcedure",
      procedure: { id: "p", name: "P", importedAt: NOW, source: { kind: "md", text: "" }, intro: "", steps: [{ title: "a", body: "" }, { title: "b", body: "" }] },
    });
    const check = (index: number, checked = true): Action => ({ t: "checkStep", id: "p", index, checked, at: NOW });
    expect(fire(d, check(0))).toBe("step");
    expect(fire(run(d, check(0)), check(1))).toBe("procedure");
    expect(fire(run(d, check(0)), check(0, false))).toBeNull();
  });

  it("celebrates a task moving to done, and more when it was the project's last", () => {
    const task = (id: string, status: "todo" | "done", title = id): Action => ({ t: "upsertTask", task: { id, projectId: "p", title, status } });
    const d = run(base, { t: "upsertProject", p: { id: "p", name: "P", archived: false } }, task("a", "todo"), task("b", "todo"));
    expect(fire(d, task("a", "done"))).toBe("task");
    const one = run(d, task("a", "done"));
    expect(fire(one, task("b", "done"))).toBe("project");
    expect(fire(one, task("a", "done", "renamed"))).toBeNull();
    expect(fire(one, task("a", "todo"))).toBeNull();
    expect(fire(d, task("new", "done"))).toBeNull();
    expect(fire(d, { t: "upsertProject", p: { id: "p", name: "P", archived: true } })).toBeNull();
  });

  it("celebrates a finished focus round and an exercise done, not skips or rounds that ran out before the app started", () => {
    const start = (now: string): Action => ({ t: "focusTimer", cmd: { do: "start", target: { kind: "free" }, id: "r" }, now });
    const tick = (now: string): Action => ({ t: "focusTimer", cmd: { do: "tick" }, now });
    const running = run(base, start(NOW));
    expect(fire(running, tick("2026-12-12T10:01:00.000Z"))).toBeNull();
    expect(fire(running, tick("2026-12-12T10:30:00.000Z"))).toBe("round");
    expect(fire(running, { t: "focusTimer", cmd: { do: "stop" }, now: "2026-12-12T10:05:00.000Z" })).toBeNull();
    expect(fire(run(base, start("2026-12-11T10:00:00.000Z")), tick(NOW))).toBeNull();

    const onBreak = run(running, tick("2026-12-12T10:26:00.000Z"));
    const answer = (result: "done" | "skipped"): Action => ({ t: "answerPrompt", result, at: NOW });
    expect(fire(onBreak, answer("done"))).toBe("exercise");
    expect(fire(onBreak, answer("skipped"))).toBeNull();
    expect(fire(base, answer("done"))).toBeNull();
  });

  it("uses the bigger quest show when the action finishes a daily quest", () => {
    const d: AppData = { ...base, quests: [{ id: "q", trackId: course.id, day: DAY, kind: "course-minutes", target: 30, label: "30 minutes" }] };
    const e = { ...entry, trackId: course.id, subtopicIds: [chapter], minutes: 30 };
    expect(fire(d, { t: "addEntry", e })).toBe("quest");
    expect(fire(run(d, { t: "addEntry", e }), { t: "addEntry", e: { ...e, id: "e2" } })).toBe("session");
  });
});

describe("the celebrate setting", () => {
  const load = (settings: object) => migrate({ ...defaultData(), settings }).settings;

  it("carries over the old procedure-steps choice and drops the old name", () => {
    const { celebrate: _, ...settings } = defaultData().settings;
    expect(load({ ...settings, celebrateSteps: false }).celebrate).toBe(false);
    expect(load({ ...settings, celebrateSteps: false })).not.toHaveProperty("celebrateSteps");
    expect(load(settings).celebrate).toBe(true);
    expect(load({ ...settings, celebrate: true, celebrateSteps: false }).celebrate).toBe(true);
  });
});
