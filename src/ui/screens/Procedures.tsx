/** Procedures: import a .md or .docx runbook and work through it step by step. No XP. */
import { useRef, useState } from "react";
import { parseSource, progress } from "../../core/procedures";
import { newId } from "../../core/data";
import { localDay } from "../../core/dates";
import type { Procedure, ProcedureSource } from "../../core/types";
import { readDocxParts } from "../../platform/docx";
import { pickProcedurePath, readPickedBytes, tauriFs } from "../../platform/tauriFs";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ProcedureRunner } from "../components/ProcedureRunner";
import { useApp } from "../state";
import { Tip } from "../components/Tip";

export function Procedures() {
  const { data, dispatch } = useApp();
  const [openId, setOpenId] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<Procedure | null>(null);
  const [deleting, setDeleting] = useState<Procedure | null>(null);
  const [name, setName] = useState("");
  const importRef = useRef<HTMLButtonElement>(null);
  const open = data.procedures.find((p) => p.id === openId);

  async function importProcedure() {
    setError(null);
    let path: string | null = null;
    try {
      path = await pickProcedurePath();
      if (!path) return;
      const file = path.split(/[\\/]/).pop()!;
      const isDocx = /\.docx$/i.test(file);
      const source: ProcedureSource = isDocx
        ? { kind: "docx", ...(await readDocxParts(await readPickedBytes(path))) }
        : { kind: "md", text: await tauriFs.readText(path) };
      const parsed = parseSource(source, file.replace(/\.(md|markdown|docx)$/i, ""));
      if (!parsed) {
        setError(`No steps found in ${file}, so nothing was imported. Number the steps (1. 2. 3.) or give each one a Heading 2 or Heading 3 (## or ### in Markdown), then import it again.`);
        return;
      }
      const procedure: Procedure = { id: newId(), importedAt: new Date().toISOString(), source, ...parsed };
      dispatch({ t: "addProcedure", procedure });
      setOpenId(procedure.id);
    } catch {
      // The reason isn't shown or logged: it can quote the file, which is work material.
      setError("That file couldn't be read, so nothing was imported. Check that it is a .md or .docx file and that no other program has it locked, then try again.");
    }
  }

  if (open) return <ProcedureRunner key={open.id} procedure={open} onBack={() => setOpenId(undefined)} />;

  return (
    <div className="page">
      <header className="page-head">
        <h1>Procedures</h1>
        <Tip id="procedures" />
        <p className="muted">Procedures are stored on this computer only and never sent to the coach.</p>
      </header>
      <div className="row">
        <button ref={importRef} className="btn primary" onClick={importProcedure}>Import procedure</button>
      </div>
      {error && <div className="banner error" role="alert">{error}</div>}
      {!data.procedures.length && (
        <section className="card">
          <p>No procedures yet. Import a Markdown (.md) or Word (.docx) file with numbered steps or one heading per step.</p>
        </section>
      )}
      {data.procedures.length > 0 && (
        <section className="card" aria-label="Imported procedures">
          <ul className="plain-list procedure-list">
            {data.procedures.map((p) => {
              const { done, total } = progress(p);
              return (
                <li key={p.id} className="row">
                  <div className="grow">
                    <strong>{p.name}</strong>
                    <div className="muted small">
                      <span className="num">{total} {total === 1 ? "step" : "steps"} · {done} of {total} done</span>
                      {" · "}{p.lastRunAt ? `last run ${localDay(new Date(p.lastRunAt))}` : "not run yet"}
                    </div>
                    <span className="bar" aria-hidden="true"><span style={{ width: `${(100 * done) / total}%` }} /></span>
                  </div>
                  <button className="btn small" aria-label={`Open ${p.name}`} onClick={() => setOpenId(p.id)}>Open</button>
                  <button className="btn small" aria-label={`Rename ${p.name}`} onClick={() => { setName(p.name); setRenaming(p); }}>Rename</button>
                  <button className="btn small danger" aria-label={`Delete ${p.name}`} onClick={() => setDeleting(p)}>Delete</button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {renaming && (
        <ConfirmDialog title={`Rename ${renaming.name}`} onCancel={() => setRenaming(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            dispatch({ t: "renameProcedure", id: renaming.id, name });
            setRenaming(null);
          }}>
            <label>
              <span className="label">Name</span>
              <input value={name} required onChange={(e) => setName(e.target.value)} />
            </label>
            <div className="actions">
              <button type="button" className="btn" onClick={() => setRenaming(null)}>Cancel</button>
              <button type="submit" className="btn primary">Save name</button>
            </div>
          </form>
        </ConfirmDialog>
      )}
      {deleting && (
        <ConfirmDialog alert title={`Delete ${deleting.name}?`} onCancel={() => setDeleting(null)}>
          <p>The procedure and its progress are removed from Skilltree. The file you imported is not touched.</p>
          <div className="actions">
            <button className="btn" onClick={() => setDeleting(null)}>Keep procedure</button>
            <button className="btn danger" onClick={() => {
              dispatch({ t: "deleteProcedure", id: deleting.id });
              setDeleting(null);
              // The button that opened the dialog goes with the procedure.
              window.setTimeout(() => importRef.current?.focus());
            }}>Delete procedure</button>
          </div>
        </ConfirmDialog>
      )}
    </div>
  );
}
