import { useState } from "react";
import { newId } from "../../core/data";
import { splitTodos } from "../../core/personal";
import type { Todo } from "../../core/types";
import { useApp } from "../state";
import { useCelebrate } from "../useCelebrate";
import { Dialog } from "./Work";
import { Tip } from "../components/Tip";
import { DatePicker } from "../components/DatePicker";

export function Personal() {
  const { data, dispatch, today } = useApp();
  const run = useCelebrate();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [editing, setEditing] = useState<Todo | null>(null);
  const [deleting, setDeleting] = useState<Todo | null>(null);
  const { open, done } = splitTodos(data.todos);

  const item = (t: Todo) => (
    <li key={t.id} className="row">
      <label className="check-label grow">
        <input type="checkbox" checked={!!t.done} onChange={(e) => {
          const { done: _, ...rest } = t;
          run({ t: "upsertTodo", todo: e.target.checked ? { ...rest, done: today } : rest });
        }} />
        <span>{t.title}</span>
      </label>
      {t.done
        ? <span className="muted small mono">done {t.done}</span>
        : t.due && <span className={`small mono ${t.due < today ? "todo-late" : "muted"}`}>{t.due < today ? "overdue" : "due"} {t.due}</span>}
      <button className="btn small" aria-label={`Edit ${t.title}`} onClick={() => setEditing(t)}>Edit</button>
      <button className="btn small danger" aria-label={`Delete ${t.title}`} onClick={() => setDeleting(t)}>Delete</button>
    </li>
  );

  return (
    <div className="page">
      <header className="page-head">
        <h1>Personal</h1>
        <Tip id="personal" />
        <p className="muted">Home to-dos earn no XP and stay out of your study and work totals.</p>
      </header>

      <section className="card">
        <form className="form-row" onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          dispatch({ t: "upsertTodo", todo: { id: newId(), title: title.trim(), ...(due ? { due } : {}) } });
          setTitle("");
          setDue("");
        }}>
          <label><span className="label">To-do</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="todo-due"><span className="label">Due date (optional)</span><DatePicker clearable value={due} onChange={setDue} /></label>
          <button className="btn primary" disabled={!title.trim()}>Add to-do</button>
        </form>
      </section>

      <section className="card" aria-labelledby="todo-h">
        <h2 id="todo-h">To do <span className="muted">{open.length}</span></h2>
        {open.length ? <ul className="plain-list">{open.map(item)}</ul> : <p className="muted">Nothing to do. Add something above.</p>}
      </section>

      {done.length > 0 && (
        <section className="card" aria-labelledby="done-h">
          <h2 id="done-h">Done <span className="muted">{done.length}</span></h2>
          <ul className="plain-list">{done.map(item)}</ul>
        </section>
      )}

      {editing && <EditDialog todo={editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <Dialog title="Delete to-do" onClose={() => setDeleting(null)}>
          <p>Delete "{deleting.title}"? This can't be undone.</p>
          <div className="actions">
            <button className="btn" autoFocus onClick={() => setDeleting(null)}>Cancel</button>
            <button className="btn danger" onClick={() => { dispatch({ t: "deleteTodo", id: deleting.id }); setDeleting(null); }}>Delete to-do</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function EditDialog({ todo, onClose }: { todo: Todo; onClose: () => void }) {
  const { dispatch } = useApp();
  const [title, setTitle] = useState(todo.title);
  const [due, setDue] = useState(todo.due ?? "");
  return (
    <Dialog title="Edit to-do" onClose={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        const { due: _, ...rest } = todo;
        dispatch({ t: "upsertTodo", todo: { ...rest, title: title.trim(), ...(due ? { due } : {}) } });
        onClose();
      }}>
        <label><span className="label">To-do</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label><span className="label">Due date (optional)</span><DatePicker clearable value={due} onChange={setDue} /></label>
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary" disabled={!title.trim()}>Save changes</button>
        </div>
      </form>
    </Dialog>
  );
}
