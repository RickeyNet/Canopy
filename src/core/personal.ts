/** Personal to-dos: the order the Personal screen lists them in. */
import type { Todo } from "./types";

/**
 * Open to-dos by due day (undated last, equals in the order added), and done ones, the latest first.
 */
export function splitTodos(todos: Todo[]): { open: Todo[]; done: Todo[] } {
  // "~" sorts after every YYYY-MM-DD day.
  const due = (t: Todo) => t.due ?? "~";
  return {
    open: todos.filter((t) => !t.done).sort((a, b) => (due(a) < due(b) ? -1 : due(a) > due(b) ? 1 : 0)),
    done: todos.filter((t) => t.done).sort((a, b) => b.done!.localeCompare(a.done!)),
  };
}
