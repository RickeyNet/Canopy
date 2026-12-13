/** Add a custom course, or edit one: name, platform, skills and a pasted chapter list. */
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { buildCustomCourse, lostTicks } from "../../core/customCourse";
import { COURSE_PLATFORMS, SKILL_NAME, SKILLS, type CoursePack, type CoursePlatform } from "../../core/types";
import { useApp } from "../state";

export function CustomCourseDialog({ editing, onClose, onSaved }: {
  editing?: CoursePack; onClose: () => void; onSaved: (pack: CoursePack) => void;
}) {
  const { data, dispatch, today } = useApp();
  const [name, setName] = useState(editing?.name ?? "");
  const [platform, setPlatform] = useState<CoursePlatform>(editing?.platform ?? "Mimo");
  const [skills, setSkills] = useState(editing?.skills.filter((s) => SKILLS.includes(s)) ?? []);
  const [other, setOther] = useState(editing?.skills.filter((s) => !SKILLS.includes(s)).join(", ") ?? "");
  const [chapters, setChapters] = useState(editing?.subtopics.map((s) => s.text).join("\n") ?? "");
  const [errors, setErrors] = useState<string[]>([]);
  const lost = editing ? lostTicks(data, editing, chapters) : 0;
  const ref = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<Element | null>(document.activeElement);

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("input")?.focus();
    const prev = returnFocus.current;
    return () => (prev as HTMLElement | null)?.focus?.();
  }, []);

  /** A changed field makes the last errors out of date. */
  const change = <T,>(set: (v: T) => void) => (v: T) => { set(v); setErrors([]); };

  const save = (e: FormEvent) => {
    e.preventDefault();
    const built = buildCustomCourse(data, { name, platform, skills, otherSkills: other, chapters }, today, editing?.id);
    if (!built.pack) return setErrors(built.errors);
    dispatch({ t: editing ? "updateCourse" : "addPack", pack: built.pack });
    onSaved(built.pack);
    onClose();
  };

  // No close on a click outside: it would throw away a pasted list.
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    if (e.key === "Tab" && ref.current) {
      const f = ref.current.querySelectorAll<HTMLElement>("button, input, select, textarea");
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };

  return (
    <div className="overlay">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="cc-title" ref={ref} onKeyDown={onKey}>
        <h2 id="cc-title">{editing ? `Edit ${editing.name}` : "Add a custom course"}</h2>
        <form onSubmit={save} noValidate>
          <div className="form-row">
            <label>
              <span className="label">Course name</span>
              <input value={name} onChange={(e) => change(setName)(e.target.value)} />
            </label>
            <label>
              <span className="label">Platform</span>
              <select value={platform} onChange={(e) => change(setPlatform)(e.target.value as CoursePlatform)}>
                {COURSE_PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
          </div>
          <fieldset className="setup-group">
            <legend className="label">Skills it teaches</legend>
            <div className="row">
              {SKILLS.map((s) => (
                <label key={s} className="check-label">
                  <input type="checkbox" checked={skills.includes(s)}
                    onChange={(e) => change(setSkills)(e.target.checked ? [...skills, s] : skills.filter((x) => x !== s))} />
                  {SKILL_NAME[s] ?? s}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block">
            <span className="label">Other skills, separated by commas (optional)</span>
            <input value={other} onChange={(e) => change(setOther)(e.target.value)} />
          </label>
          <label className="block">
            <span className="label">Chapters, one per line, in course order</span>
            <textarea rows={10} value={chapters} onChange={(e) => change(setChapters)(e.target.value)} />
          </label>
          {editing && <p className="muted small">A chapter keeps its tick while its name stays the same.</p>}
          {lost > 0 && (
            <div className="banner warn" role="status">
              {lost} ticked chapter{lost === 1 ? " is" : "s are"} removed or renamed here and will lose {lost === 1 ? "its tick" : "their ticks"}.
            </div>
          )}
          {errors.length > 0 && (
            <div className="banner error" role="alert">
              <ul>{errors.map((e) => <li key={e}>{e}</li>)}</ul>
            </div>
          )}
          <div className="actions">
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn primary">{editing ? "Save course" : "Add course"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
