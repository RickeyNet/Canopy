/** Add a custom degree program from any school: school, program name and a pasted course list (code, title, credits). */
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { buildCustomDegree } from "../../core/customDegree";
import type { DegreePack } from "../../core/types";
import { useApp } from "../state";

export function CustomDegreeDialog({ onClose, onSaved }: { onClose: () => void; onSaved: (pack: DegreePack) => void }) {
  const { data, dispatch, today } = useApp();
  const [school, setSchool] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [courses, setCourses] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<Element | null>(document.activeElement);

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("input")?.focus();
    const prev = returnFocus.current;
    return () => (prev as HTMLElement | null)?.focus?.();
  }, []);

  /** A changed field makes the last errors out of date. */
  const change = (set: (v: string) => void) => (v: string) => { set(v); setErrors([]); };

  const save = (e: FormEvent) => {
    e.preventDefault();
    const built = buildCustomDegree(data, { school, name, programCode: code, courses }, today);
    if (!built.pack) return setErrors(built.errors);
    dispatch({ t: "addDegreePack", pack: built.pack });
    onSaved(built.pack);
    onClose();
  };

  // No close on a click outside: it would throw away a pasted list.
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    if (e.key === "Tab" && ref.current) {
      const f = ref.current.querySelectorAll<HTMLElement>("button, input, textarea");
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };

  return (
    <div className="overlay">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="cd-title" ref={ref} onKeyDown={onKey}>
        <h2 id="cd-title">Add a custom degree</h2>
        <form onSubmit={save} noValidate>
          <div className="form-row">
            <label>
              <span className="label">School</span>
              <input value={school} onChange={(e) => change(setSchool)(e.target.value)} />
            </label>
            <label>
              <span className="label">Degree program</span>
              <input value={name} onChange={(e) => change(setName)(e.target.value)} />
            </label>
            <label>
              <span className="label">Program code (optional)</span>
              <input value={code} onChange={(e) => change(setCode)(e.target.value)} />
            </label>
          </div>
          <label className="block">
            <span className="label">Courses, one per line: code, title, credits</span>
            <textarea rows={10} value={courses} onChange={(e) => change(setCourses)(e.target.value)} placeholder={"CS 101, Introduction to Programming, 3"} />
          </label>
          <p className="muted small">Separate the three parts with commas or tabs (a table pasted from a spreadsheet works). A title may hold commas.</p>
          {errors.length > 0 && (
            <div className="banner error" role="alert">
              <ul>{errors.map((e) => <li key={e}>{e}</li>)}</ul>
            </div>
          )}
          <div className="actions">
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn primary">Add degree</button>
          </div>
        </form>
      </div>
    </div>
  );
}
