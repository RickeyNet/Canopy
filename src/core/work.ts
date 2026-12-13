/** Work task rules: which task comes next, and the focus time each task has had. */
import { sessionMinutes } from "./focus";
import type { AppData, WorkTask } from "./types";

/**
 * The task to work on next: the earliest-due `doing` task, else the earliest-due `todo` task. Tasks without a
 * due date come after dated ones; equals keep their list order. Done tasks and archived projects don't count.
 */
export function nextWorkTask(data: Pick<AppData, "projects" | "tasks">): WorkTask | undefined {
  const live = new Set(data.projects.filter((p) => !p.archived).map((p) => p.id));
  // "~" sorts after every YYYY-MM-DD day.
  const due = (t: WorkTask) => t.due ?? "~";
  for (const status of ["doing", "todo"] as const) {
    const open = data.tasks.filter((t) => t.status === status && live.has(t.projectId));
    if (open.length) return open.reduce((best, t) => (due(t) < due(best) ? t : best));
  }
  return undefined;
}

/** Focused minutes per task id, from completed work rounds (the same rounds today's totals count). */
export function taskMinutes(data: Pick<AppData, "focusSessions">): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of data.focusSessions) {
    if (s.kind !== "work" || !s.completed || !s.taskId) continue;
    out.set(s.taskId, (out.get(s.taskId) ?? 0) + sessionMinutes(s));
  }
  return out;
}
