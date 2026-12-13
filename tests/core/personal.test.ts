import { describe, expect, it } from "vitest";
import { defaultData, migrate, reducer } from "../../src/core/data";
import { splitTodos } from "../../src/core/personal";
import type { Todo } from "../../src/core/types";
import { totalXp } from "../../src/core/xp";

const todo = (id: string, over: Partial<Todo> = {}): Todo => ({ id, title: id, ...over });

describe("personal to-dos", () => {
  it("adds, edits, ticks and deletes, for no XP", () => {
    let d = reducer(defaultData(), { t: "upsertTodo", todo: todo("a") });
    d = reducer(d, { t: "upsertTodo", todo: todo("a", { title: "Fix the gate", done: "2026-12-12" }) });
    expect(d.todos).toEqual([{ id: "a", title: "Fix the gate", done: "2026-12-12" }]);
    expect(totalXp(d)).toBe(0);
    expect(reducer(d, { t: "upsertTodo", todo: todo("b", { title: "  " }) })).toBe(d);
    expect(reducer(d, { t: "deleteTodo", id: "a" }).todos).toEqual([]);
  });

  it("lists open ones by due day, undated last, and done ones latest first", () => {
    const { open, done } = splitTodos([
      todo("undated"), todo("later", { due: "2027-01-02" }), todo("soon", { due: "2026-12-13" }),
      todo("old", { done: "2026-12-01" }), todo("new", { done: "2026-12-11" }),
    ]);
    expect(open.map((t) => t.id)).toEqual(["soon", "later", "undated"]);
    expect(done.map((t) => t.id)).toEqual(["new", "old"]);
  });

  it("loads older files with none, and repairs a bad date", () => {
    const { todos: _, ...old } = defaultData();
    expect(migrate(old).todos).toEqual([]);
    expect(migrate({ ...old, todos: [{ id: "a", title: "Mow", due: "soon" }, { id: "b" }] }).todos).toEqual([{ id: "a", title: "Mow" }]);
  });
});
