import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { isEditableCourse } from "../../core/customCourse";
import { isBundledPack, listPacks, packDeleteBlock, readAnyPackFile } from "../../core/packs";
import { isCoursePack, type CoursePack, type DegreePack, type Pack } from "../../core/types";
import { pickPackExportPath, pickPackImportPath, tauriFs } from "../../platform/tauriFs";
import { useApp } from "../state";
import { CustomCourseDialog } from "./CustomCourseDialog";

/**
 * Settings → Packs: every pack, export to JSON, import or add a custom one, edit a custom course, delete an unused one.
 * Custom degrees are listed too, to export and import (degree tracks are never deleted, so neither are their programs).
 */
export function CertPacksCard() {
  const { data, dispatch } = useApp();
  const [msg, setMsg] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [deleting, setDeleting] = useState<Pack | null>(null);
  /** The custom-course form: "new", or the course being edited. */
  const [form, setForm] = useState<CoursePack | "new" | null>(null);
  const importRef = useRef<HTMLButtonElement>(null);
  const say = (text: string | null, problems: string[] = []) => { setMsg(text); setErrors(problems); };

  async function exportPack(pack: Pack | DegreePack) {
    try {
      const path = await pickPackExportPath(pack.id);
      if (!path) return;
      await tauriFs.writeText(path, JSON.stringify(pack, null, 2));
      say(`Exported ${pack.name} to ${path}`);
    } catch (e) {
      say(`Export failed: ${String(e)}. Try a different folder.`);
    }
  }

  async function importPack() {
    try {
      const path = await pickPackImportPath();
      if (!path) return;
      const read = readAnyPackFile(await tauriFs.readText(path), data.customPacks, data.customDegrees);
      if (read.errors) return say("That pack wasn't imported. Fix these in the file, then import it again:", read.errors);
      if (read.degree) {
        dispatch({ t: "addDegreePack", pack: read.degree });
        return say(`Imported ${read.degree.name}. Start it from Profile's Degree card.`);
      }
      dispatch({ t: "addPack", pack: read.pack });
      say(`Imported ${read.pack.name}. Start it from Profile, or on the setup page if you have no goal.`);
    } catch (e) {
      say(`That file couldn't be read (${String(e)}). Nothing was changed.`);
    }
  }

  return (
    <section className="card" aria-labelledby="packs-h">
      <h2 id="packs-h">Packs</h2>
      <p className="muted small">A pack is one exam blueprint, one course or one custom degree. Add a course from its chapter list, or export a pack, change its id, name and topics, then import the file.</p>
      <ul className="plain-list">
        {listPacks(data.customPacks).map((p) => {
          const custom = !isBundledPack(p.id);
          return (
            <li key={p.id} className="row">
              <div className="grow">
                <strong>{p.name}</strong>
                <span className="pill">{custom ? "Custom" : "Bundled"}</span>
                <div className="muted small">{isCoursePack(p) ? `${p.platform} course` : `${p.examCode} v${p.blueprintVersion}`} · <span className="mono">{p.id}</span></div>
              </div>
              {isEditableCourse(p) && (
                <button className="btn small" aria-label={`Edit ${p.name}`} onClick={() => { say(null); setForm(p); }}>Edit</button>
              )}
              <button className="btn small" aria-label={`Export ${p.name}`} onClick={() => exportPack(p)}>Export</button>
              {custom && (
                <button className="btn small danger" aria-label={`Delete ${p.name}`} onClick={() => {
                  const block = packDeleteBlock(data, p.id);
                  if (block) say(block);
                  else { say(null); setDeleting(p); }
                }}>Delete</button>
              )}
            </li>
          );
        })}
        {data.customDegrees.map((d) => (
          <li key={d.id} className="row">
            <div className="grow">
              <strong>{d.name}</strong>
              <span className="pill">Custom degree</span>
              <div className="muted small">{d.school} · {d.courses.length} courses · <span className="mono">{d.id}</span></div>
            </div>
            <button className="btn small" aria-label={`Export ${d.name}`} onClick={() => exportPack(d)}>Export</button>
          </li>
        ))}
      </ul>
      <div className="row">
        <button className="btn" onClick={() => { say(null); setForm("new"); }}>Add a custom course</button>
        <button ref={importRef} className="btn" onClick={importPack}>Import pack</button>
      </div>
      {msg && (
        <div className={`banner${errors.length ? " error" : ""}`} role={errors.length ? "alert" : "status"}>
          {msg}
          {errors.length > 0 && <ul>{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
        </div>
      )}
      {form && (
        <CustomCourseDialog
          editing={form === "new" ? undefined : form}
          onClose={() => setForm(null)}
          onSaved={(c) => say(form === "new" ? `Added ${c.name}. Start it from Profile.` : `Saved ${c.name}.`)}
        />
      )}
      {deleting && (
        <DeleteDialog
          name={deleting.name}
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            dispatch({ t: "deletePack", id: deleting.id });
            say(`Deleted ${deleting.name}.`);
            setDeleting(null);
            // The button that opened the dialog goes with the pack.
            window.setTimeout(() => importRef.current?.focus());
          }}
        />
      )}
    </section>
  );
}

function DeleteDialog({ name, onCancel, onConfirm }: { name: string; onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<Element | null>(document.activeElement);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    const prev = returnFocus.current;
    return () => (prev as HTMLElement | null)?.focus?.();
  }, []);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") onCancel();
    if (e.key === "Tab" && ref.current) {
      const f = ref.current.querySelectorAll<HTMLElement>("button");
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="dialog small" role="alertdialog" aria-modal="true" aria-labelledby="dp-title" ref={ref} onKeyDown={onKey}>
        <h2 id="dp-title">Delete {name}?</h2>
        <p>The custom pack is removed from Skilltree. To add it again you need its JSON file.</p>
        <div className="actions">
          <button className="btn" onClick={onCancel}>Keep pack</button>
          <button className="btn danger" onClick={onConfirm}>Delete pack</button>
        </div>
      </div>
    </div>
  );
}
