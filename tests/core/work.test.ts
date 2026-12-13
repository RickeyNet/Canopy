import { describe, expect, it } from "vitest";
import { nextWorkTask, taskMinutes } from "../../src/core/work";
import type { FocusSession, Project, WorkTask } from "../../src/core/types";
import { mkData } from "./fixtures";

const projects: Project[] = [
  { id: "p", name: "Migration", archived: false },
  { id: "old", name: "Old", archived: true },
];
const task = (id: string, over: Partial<WorkTask> = {}): WorkTask => ({ id, projectId: "p", title: id, status: "todo", ...over });
const next = (...tasks: WorkTask[]) => nextWorkTask({ projects, tasks })?.id;

describe("next work task", () => {
  it("picks the earliest-due doing task, even when a todo task is due sooner", () => {
    expect(next(
      task("todo-soon", { due: "2026-12-01" }),
      task("doing-late", { status: "doing", due: "2026-12-30" }),
      task("doing-soon", { status: "doing", due: "2026-12-20" }),
    )).toBe("doing-soon");
  });

  it("falls back to the earliest-due todo task", () => {
    expect(next(
      task("late", { due: "2027-01-05" }),
      task("soon", { due: "2026-12-15" }),
      task("finished", { status: "done", due: "2026-12-01" }),
    )).toBe("soon");
  });

  it("puts tasks without a due date after dated ones, keeping list order among equals", () => {
    expect(next(task("undated"), task("dated", { due: "2027-06-01" }))).toBe("dated");
    expect(next(task("first"), task("second"))).toBe("first");
    expect(next(task("a", { due: "2026-12-15" }), task("b", { due: "2026-12-15" }))).toBe("a");
  });

  it("prefers an undated doing task over a dated todo task", () => {
    expect(next(task("todo", { due: "2026-12-01" }), task("doing", { status: "doing" }))).toBe("doing");
  });

  it("skips done tasks and archived projects", () => {
    expect(next(task("finished", { status: "done" }), task("shelved", { projectId: "old", status: "doing" }))).toBeUndefined();
  });
});

describe("focus minutes per task", () => {
  const session = (id: string, minutes: number, over: Partial<FocusSession> = {}): FocusSession => ({
    id, start: "2026-12-11T10:00:00.000Z", end: new Date(Date.parse("2026-12-11T10:00:00.000Z") + minutes * 60_000).toISOString(),
    kind: "work", taskId: "a", completed: true, ...over,
  });

  it("adds up the completed work rounds of each task", () => {
    const data = mkData({
      focusSessions: [session("1", 25), session("2", 50), session("3", 25, { taskId: "b" })],
    });
    expect(taskMinutes(data)).toEqual(new Map([["a", 75], ["b", 25]]));
  });

  it("leaves out skipped or stopped rounds and other kinds of round", () => {
    const data = mkData({
      focusSessions: [
        session("1", 10, { completed: false }),
        session("2", 25, { kind: "free", taskId: undefined }),
        session("3", 25, { kind: "study", taskId: undefined }),
      ],
    });
    expect(taskMinutes(data).size).toBe(0);
  });
});
