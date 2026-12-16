/** Local runbooks and notes, browsed in the folders they came from. */
import { useMemo, useRef, useState } from "react";
import { parseSource, progress, sourceMarkdown } from "../../core/procedures";
import { folderContents } from "../../core/procedureFolder";
import { newId } from "../../core/data";
import { localDay } from "../../core/dates";
import type { Procedure, ProcedureSource } from "../../core/types";
import { readDocxParts } from "../../platform/docx";
import { readProcedureFolder } from "../../platform/procedureFolder";
import { pickProcedurePath, readPickedBytes, tauriFs } from "../../platform/tauriFs";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Markdown } from "../components/Markdown";
import { ProcedureRunner } from "../components/ProcedureRunner";
import { Tip } from "../components/Tip";
import { useApp } from "../state";

type Removal = { name: string; id: string } | { name: string; folder: string; count: number };

export function Procedures() {
  const { data, dispatch } = useApp();
  const [folder, setFolder] = useState("");
  const [openId, setOpenId] = useState<string>();
  const [lastOpen, setLastOpen] = useState<string>();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<Procedure | null>(null);
  const [deleting, setDeleting] = useState<Removal | null>(null);
  const [name, setName] = useState("");
  const importRef = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const open = data.procedures.find((p) => p.id === openId);
  const { folders, files } = useMemo(() => folderContents(data.procedures, folder), [data.procedures, folder]);
  const parts = folder ? folder.split("/") : [];

  function browse(path: string) {
    setFolder(path);
    setLastOpen(undefined);
    setError("");
    setStatus("");
  }

  async function importFolder(selection: File[]) {
    if (!selection.length) return;
    setBusy(true);
    setError("");
    try {
      const existing = new Set(data.procedures.flatMap((p) => p.path ? [p.path] : []));
      const result = await readProcedureFolder(selection, existing, (n) => setStatus(`Reading folder: ${n} of ${selection.length} files…`));
      const { files, failed, duplicates, ignored } = result;
      const notes = files.filter((p) => p.asNote).length;
      if (files.length) {
        dispatch({ t: "addProcedureFolder", files });
        setFolder(files[0].path!.split("/")[0]);
      }
      const runs = files.length - notes;
      setStatus([
        `Imported ${runs} ${runs === 1 ? "procedure" : "procedures"} and ${notes} ${notes === 1 ? "note" : "notes"}.`,
        duplicates ? `Already in Canopy: ${duplicates} (unchanged).` : "",
        ignored ? `Hidden or unsupported: ${ignored}.` : "",
        failed ? `Could not read: ${failed}.` : "",
      ].filter(Boolean).join(" "));
    } catch {
      setStatus("");
      setError("The folder couldn't be read. Try choosing a smaller folder.");
    } finally {
      setBusy(false);
    }
  }

  async function importProcedure() {
    setError("");
    setStatus("");
    try {
      const path = await pickProcedurePath();
      if (!path) return;
      const file = path.split(/[\\/]/).pop()!;
      const source: ProcedureSource = /\.docx$/i.test(file)
        ? { kind: "docx", ...(await readDocxParts(await readPickedBytes(path))) }
        : { kind: "md", text: await tauriFs.readText(path) };
      const parsed = parseSource(source, file.replace(/\.(md|markdown|docx)$/i, ""));
      if (!parsed) {
        setError("No steps found. Use a numbered list, a checklist or a Heading 2 or 3 for each step, then import again.");
        return;
      }
      const procedure: Procedure = { id: newId(), importedAt: new Date().toISOString(), source, ...parsed };
      dispatch({ t: "addProcedure", procedure });
      setFolder("");
      setOpenId(procedure.id);
    } catch {
      // The reason isn't shown or logged: it can quote the file, which is work material.
      setError("That file couldn't be read, so nothing was imported. Check that it is a .md or .docx file and that no other program has it locked, then try again.");
    }
  }

  if (open) {
    const back = () => {
      setLastOpen(open.id);
      setOpenId(undefined);
    };
    if (!open.asNote) return <ProcedureRunner key={open.id} procedure={open} onBack={back} />;
    return (
      <div className="page">
        <header className="page-head">
          <button className="link back" onClick={back}>Back to procedures</button>
          <h1>{open.name}</h1>
          <span className="muted small procedure-path">{open.path}</span>
        </header>
        {!!open.steps.length && <div className="row">
          <button className="btn" onClick={() => dispatch({ t: "toggleProcedureView", id: open.id })}>View as procedure</button>
        </div>}
        <section className="card"><Markdown text={sourceMarkdown(open.source)} /></section>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Procedures</h1>
        <Tip id="procedures" />
        <p className="muted">Import a local copy of Markdown and Word files. Canopy never edits the originals or sends them to the coach.</p>
      </header>
      <div className="row">
        <button ref={importRef} className="btn primary" disabled={busy} onClick={importProcedure}>Import procedure</button>
        <button className="btn" disabled={busy} onClick={() => picker.current?.click()}>Import folder</button>
        <input ref={picker} type="file" hidden webkitdirectory="" multiple onChange={(e) => {
          void importFolder(Array.from(e.target.files ?? []));
          e.target.value = "";
        }} />
      </div>
      {status && <div className="banner" role="status">{status}</div>}
      {error && <div className="banner error" role="alert">{error}</div>}
      {!data.procedures.length && (
        <section className="card">
          <p>Import a runbook or choose an entire folder, like an Obsidian vault. Numbered steps and checklists open as procedures. You can read other files as notes.</p>
        </section>
      )}
      {data.procedures.length > 0 && (
        <section className="card" aria-label="Imported procedures and notes">
          {folder && <nav className="row procedure-path" aria-label="Procedure folders">
            <button className="link" onClick={() => browse("")}>All files</button>
            {parts.map((part, i) => (
              <span key={i}>/ {i === parts.length - 1 ? <strong aria-current="page">{part}</strong> :
                <button className="link" onClick={() => browse(parts.slice(0, i + 1).join("/"))}>{part}</button>}
              </span>
            ))}
          </nav>}
          <ul className="plain-list procedure-list">
            {folders.map(({ name, count }) => {
              const path = folder ? `${folder}/${name}` : name;
              return (
                <li key={path} className="row">
                  <div className="grow">
                    <button className="link" onClick={() => browse(path)}>{name}/</button>
                    <div className="muted small">Folder · {count} {count === 1 ? "file" : "files"}</div>
                  </div>
                  <button className="btn small" aria-label={`Open folder ${name}`} onClick={() => browse(path)}>Open</button>
                  <button className="btn small danger" aria-label={`Delete folder ${name}`} onClick={() => setDeleting({ name, folder: path, count })}>Delete folder</button>
                </li>
              );
            })}
            {files.map((p) => (
              <li key={p.id} className="row">
                <div className="grow">
                  <strong>{p.name}</strong>
                  {p.path && <div className="muted small">{p.path.split("/").pop()}</div>}
                  {p.asNote ? <span className="pill">Note</span> : <RunProgress procedure={p} />}
                </div>
                <button className="btn small" aria-label={`Open ${p.name}`} autoFocus={lastOpen === p.id} onClick={() => setOpenId(p.id)}>Open</button>
                <button className="btn small" aria-label={`Rename ${p.name}`} onClick={() => { setName(p.name); setRenaming(p); }}>Rename</button>
                <button className="btn small danger" aria-label={`Delete ${p.name}`} onClick={() => setDeleting(p)}>Delete</button>
              </li>
            ))}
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
          <p>{"folder" in deleting ? `Remove this folder and all ${deleting.count} files inside it` : "Remove this file"} and any run progress from Canopy. The original files are not touched.</p>
          <div className="actions">
            <button className="btn" onClick={() => setDeleting(null)}>Cancel</button>
            <button className="btn danger" onClick={() => {
              if ("folder" in deleting) dispatch({ t: "deleteProcedureFolder", path: deleting.folder });
              else dispatch({ t: "deleteProcedure", id: deleting.id });
              browse(folders.length + files.length === 1 ? "" : folder);
              setDeleting(null);
              window.setTimeout(() => importRef.current?.focus());
            }}>{"folder" in deleting ? "Delete folder" : "Delete file"}</button>
          </div>
        </ConfirmDialog>
      )}
    </div>
  );
}

function RunProgress({ procedure: p }: { procedure: Procedure }) {
  const { done, total } = progress(p);
  return <>
    <div className="muted small">
      <span className="num">{total} {total === 1 ? "step" : "steps"} · {done} of {total} done</span>
      {" · "}{p.lastRunAt ? `last run ${localDay(new Date(p.lastRunAt))}` : "not run yet"}
    </div>
    <span className="bar" aria-hidden="true"><span style={{ width: `${(100 * done) / total}%` }} /></span>
  </>;
}
