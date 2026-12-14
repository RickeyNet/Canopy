/** Which of the user's actions are celebrated, and how big each celebration is. The drawing is `ui/fireworks.ts`. */
import type { Action } from "./data";
import { questDone } from "./quests";
import type { AppData } from "./types";

export type Celebration =
  | "step" | "chapter" | "exercise" | "session" | "round" | "task" | "quest" | "procedure" | "project" | "achievement" | "passed";

export interface Show {
  /** Rockets launched from the bottom edge. A bigger show replaces a smaller one that is still running. */
  bursts: number;
  sparks: number;
  ms: number;
}

export const SHOWS: Record<Celebration, Show> = {
  step: { bursts: 4, sparks: 50, ms: 1500 },
  chapter: { bursts: 5, sparks: 60, ms: 1700 },
  exercise: { bursts: 5, sparks: 60, ms: 1700 },
  session: { bursts: 6, sparks: 60, ms: 1800 },
  round: { bursts: 7, sparks: 60, ms: 1900 },
  task: { bursts: 7, sparks: 60, ms: 1900 },
  quest: { bursts: 9, sparks: 70, ms: 2100 },
  procedure: { bursts: 10, sparks: 70, ms: 2200 },
  project: { bursts: 10, sparks: 70, ms: 2200 },
  achievement: { bursts: 12, sparks: 80, ms: 2400 },
  passed: { bursts: 14, sparks: 90, ms: 2500 },
};

export const biggest = (xs: Celebration[]): Celebration | null =>
  xs.reduce<Celebration | null>((best, x) => (!best || SHOWS[x].bursts > SHOWS[best].bursts ? x : best), null);

/** The completion the action itself made, going from `before` to `after`. */
function completion(before: AppData, a: Action, after: AppData, since: string): Celebration | null {
  switch (a.t) {
    case "addEntry":
    case "finishTest":
      return "session";
    case "tickChapter":
      return a.done ? "chapter" : null;
    case "tickLesson": {
      // Only a lesson being ticked (the track changes): unticking, or ticking one already done, isn't.
      const was = before.tracks.find((t) => t.id === a.trackId);
      const now = after.tracks.find((t) => t.id === a.trackId);
      if (!a.done || !was || !now || was === now) return null;
      // Ticking a chapter's last lesson finishes the chapter.
      const chapters = (t: typeof now) => Object.keys(t.chaptersDone ?? {}).length;
      return chapters(now) > chapters(was) ? "chapter" : "step";
    }
    case "setEarned": {
      // A cert ticked as earned on Profile; changing its day is an edit.
      const had = before.profile.earned.some((e) => e.packId === a.packId);
      return a.earned && !had && after.profile.earned.some((e) => e.packId === a.packId) ? "passed" : null;
    }
    case "markGoalPassed":
      return "passed";
    case "setDegreeCourse": {
      // A degree course moving to passed (not an edit of its day).
      const was = before.degrees.find((t) => t.id === a.trackId)?.courses[a.code]?.status;
      return a.state?.status === "passed" && was !== "passed" && after.degrees.find((t) => t.id === a.trackId)?.courses[a.code]?.status === "passed" ? "passed" : null;
    }
    case "answerPrompt":
      return a.result === "done" && before.focusRun.prompt.length ? "exercise" : null;
    case "checkStep": {
      if (!a.checked) return null;
      const steps = after.procedures.find((p) => p.id === a.id)?.steps;
      return !steps ? null : steps.every((s) => s.checkedAt) ? "procedure" : "step";
    }
    case "upsertTodo": {
      // Only a to-do being checked off: not a new one, an edit of a done one, or unchecking.
      const was = before.todos.find((t) => t.id === a.todo.id);
      return was && !was.done && a.todo.done ? "task" : null;
    }
    case "upsertTask": {
      // Only a task moving to done: not a new one, and not an edit of a done one.
      const was = before.tasks.find((t) => t.id === a.task.id);
      if (!was || was.status === "done" || a.task.status !== "done") return null;
      // Projects have no done state of their own: finishing the last open task completes one.
      return after.tasks.every((t) => t.projectId !== a.task.projectId || t.status === "done") ? "project" : "task";
    }
    case "focusTimer": {
      // A round that ran out before `since` (with the app closed) is old news.
      const known = new Set(before.focusSessions.map((s) => s.id));
      const finished = after.focusSessions.some((s) => s.completed && !known.has(s.id) && Date.parse(s.end) >= Date.parse(since));
      return finished ? "round" : null;
    }
    default:
      return null;
  }
}

/**
 * What to celebrate for one user action, or null. Only the actions listed here can celebrate, so loads, imports,
 * edits, deletes and undos never do. A daily quest the action finishes counts too; the bigger show wins.
 * `since` is when this run of the app started.
 */
export function celebrationFor(before: AppData, a: Action, after: AppData, since: string): Celebration | null {
  if (before === after) return null;
  const own = completion(before, a, after, since);
  // Rating a topic completes nothing by itself, but it can finish the "raise a weak topic" quest.
  if (!own && a.t !== "setConfidence") return null;
  const quest = after.quests.some((q) => questDone(q, after) && !questDone(q, before));
  return biggest([...(own ? [own] : []), ...(quest ? ["quest" as const] : [])]);
}
