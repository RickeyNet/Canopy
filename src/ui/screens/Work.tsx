import { useEffect, useRef, useState, type ReactNode } from "react";
import { newId } from "../../core/data";
import { TASK_STATUSES, type Project, type TaskStatus, type WorkTask } from "../../core/types";
import { taskMinutes } from "../../core/work";
import { useApp } from "../state";
import { useCelebrate } from "../useCelebrate";
import { Tip } from "../components/Tip";

const STATUS_LABEL: Record<TaskStatus, string> = { todo: "Todo", doing: "Doing", done: "Done" };

/** A modal that traps focus, closes on Esc and gives focus back when it goes. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<Element | null>(document.activeElement);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("input")?.focus();
    const prev = returnFocus.current;
    return () => (prev as HTMLElement | null)?.focus?.();
  }, []);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    if (e.key === "Tab" && ref.current) {
      const f = ref.current.querySelectorAll<HTMLElement>("button:not(:disabled), input, select, textarea");
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog small" role="dialog" aria-modal="true" aria-labelledby="work-dialog-title" ref={ref} onKeyDown={onKey}>
        <h2 id="work-dialog-title">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function TaskDialog({ task, isNew, onClose }: { task: WorkTask; isNew: boolean; onClose: () => void }) {
  const run = useCelebrate();
  const [title, setTitle] = useState(task.title);
  const [status, setStatus] = useState(task.status);
  const [due, setDue] = useState(task.due ?? "");
  const [notes, setNotes] = useState(task.notes ?? "");
  return (
    <Dialog title={isNew ? "Add a task" : "Edit task"} onClose={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        run({
          t: "upsertTask",
          task: {
            id: task.id, projectId: task.projectId, title: title.trim(), status,
            ...(due ? { due } : {}), ...(notes.trim() ? { notes: notes.trim() } : {}),
          },
        });
        onClose();
      }}>
        <label><span className="label">Title</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <div className="form-row">
          <label><span className="label">Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              {TASK_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </label>
          <label><span className="label">Due date (optional)</span><input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
        </div>
        <label><span className="label">Notes (optional)</span><textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary" disabled={!title.trim()}>{isNew ? "Add task" : "Save changes"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function RenameDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const { dispatch } = useApp();
  const [name, setName] = useState(project.name);
  return (
    <Dialog title="Rename project" onClose={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        dispatch({ t: "upsertProject", p: { ...project, name: name.trim() } });
        onClose();
      }}>
        <label><span className="label">Project name</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary" disabled={!name.trim()}>Rename project</button>
        </div>
      </form>
    </Dialog>
  );
}

function TaskItem(p: { task: WorkTask; minutes: number; moved: boolean; onMove: (s: TaskStatus) => void; onEdit: () => void; onFocus: () => void }) {
  const { task } = p;
  const editRef = useRef<HTMLButtonElement>(null);
  // Moving a task puts it in another column as a new element, so focus has to follow it.
  useEffect(() => {
    if (p.moved) editRef.current?.focus();
  }, [p.moved]);
  return (
    <li className="task">
      <div className="task-title">{task.title}</div>
      <div className="muted mono">{task.due ? `Due ${task.due}` : "No due date"} · {p.minutes} min focused</div>
      {task.notes && <div className="muted small task-notes">{task.notes}</div>}
      <div className="row">
        {task.status !== "done" && (
          <button className="btn small primary" aria-label={`Start focus on ${task.title}`} onClick={p.onFocus}>Start focus</button>
        )}
        <button ref={editRef} className="btn small" aria-label={`Edit ${task.title}`} onClick={p.onEdit}>Edit</button>
        {TASK_STATUSES.filter((s) => s !== task.status).map((s) => (
          <button key={s} className="btn small" aria-label={`Move ${task.title} to ${s}`} onClick={() => p.onMove(s)}>
            Move to {s}
          </button>
        ))}
      </div>
    </li>
  );
}

export function Work({ startFocus }: { startFocus: (taskId: string) => void }) {
  const { data, dispatch } = useApp();
  const run = useCelebrate();
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ task: WorkTask; isNew: boolean } | null>(null);
  const [renaming, setRenaming] = useState<Project | null>(null);
  const [moved, setMoved] = useState<string | null>(null);
  const minutes = taskMinutes(data);
  const live = data.projects.filter((p) => !p.archived);
  const archived = data.projects.filter((p) => p.archived);
  const setArchived = (p: Project, value: boolean) => dispatch({ t: "upsertProject", p: { ...p, archived: value } });

  return (
    <div className="page">
      <header className="page-head">
        <h1>Work</h1>
        <Tip id="tasks" />
        <p className="muted">Focus minutes come from finished work rounds; they earn no XP.</p>
      </header>

      {live.map((project) => (
        <section key={project.id} className="card">
          <div className="row">
            <h2 className="grow project-name">{project.name}</h2>
            <button className="btn small" aria-label={`Add a task to ${project.name}`}
              onClick={() => setEditing({ task: { id: newId(), projectId: project.id, title: "", status: "todo" }, isNew: true })}>
              Add task
            </button>
            <button className="btn small" aria-label={`Rename ${project.name}`} onClick={() => setRenaming(project)}>Rename</button>
            <button className="btn small" aria-label={`Archive ${project.name}`} onClick={() => setArchived(project, true)}>Archive</button>
          </div>
          <div className="board">
            {TASK_STATUSES.map((status) => {
              const tasks = data.tasks.filter((t) => t.projectId === project.id && t.status === status);
              return (
                <div key={status}>
                  <h3>{STATUS_LABEL[status]} <span className="muted">{tasks.length}</span></h3>
                  {tasks.length === 0 && <p className="muted small">No tasks here.</p>}
                  <ul className="tasks">
                    {tasks.map((task) => (
                      <TaskItem key={task.id} task={task} minutes={minutes.get(task.id) ?? 0} moved={moved === task.id}
                        onMove={(s) => { setMoved(task.id); run({ t: "upsertTask", task: { ...task, status: s } }); }}
                        onEdit={() => { setMoved(null); setEditing({ task, isNew: false }); }}
                        onFocus={() => startFocus(task.id)} />
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      <section className="card">
        <h2>Add a project</h2>
        <form className="form-row" onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          dispatch({ t: "upsertProject", p: { id: newId(), name: name.trim(), archived: false } });
          setName("");
        }}>
          <label><span className="label">Project name</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
          <button className="btn primary" disabled={!name.trim()}>Add project</button>
        </form>
      </section>

      {archived.length > 0 && (
        <section className="card">
          <h2>Archived projects</h2>
          <ul className="plain-list">
            {archived.map((p) => (
              <li key={p.id} className="row">
                <span className="grow">{p.name}</span>
                <button className="btn small" aria-label={`Restore ${p.name}`} onClick={() => setArchived(p, false)}>Restore</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {editing && <TaskDialog task={editing.task} isNew={editing.isNew} onClose={() => setEditing(null)} />}
      {renaming && <RenameDialog project={renaming} onClose={() => setRenaming(null)} />}
    </div>
  );
}
