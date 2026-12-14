/**
 * Upload your degree plan: any school's plan as a PDF, Word, Excel, CSV or text file, pasted text, or a photo. It is read
 * on this computer; the AI provider reads it only when the user presses the button that names it. Every course then goes
 * through a review table (edit, add, remove, reorder, flagged rows marked) before the custom degree is made.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  PLAN_IMAGE_PROMPT, PLAN_SYSTEM, buildImportedDegree, finishRows, moveRow, needsAi, parsePlanReply, parsePlanTable,
  parsePlanText, planTextPrompt, totalCheck, type PlanRead, type PlanRow,
} from "../../core/degreeImport";
import type { AiProvider, DegreePack } from "../../core/types";
import { aiChoice, CoachError, complete } from "../../platform/ai";
import { PLAN_ACCEPT, readPlanFile, type PlanFile } from "../../platform/planFile";
import { useApp } from "../state";
import { Combobox } from "./Combobox";

const PROVIDER_NAME: Record<AiProvider, string> = { anthropic: "Claude", "claude-code": "Claude Code", openai: "OpenAI", xai: "Grok" };

/** What was read, before the review: the file's text (kept in the pack's source note) or a picture. */
type Source = { file: string; text: string; read: PlanRead } | { file: string; image: Extract<PlanFile, { kind: "image" }> };

const blankRow = (): PlanRow => ({ code: "", title: "", credits: null, group: "", elective: false, flags: [] });

export function DegreePlanImport({ onClose, onSaved }: { onClose: () => void; onSaved: (pack: DegreePack) => void }) {
  const { data, dispatch, today } = useApp();
  const provider = PROVIDER_NAME[data.settings.aiProvider];
  const [stage, setStage] = useState<"source" | "review">("source");
  const [source, setSource] = useState<Source | null>(null);
  const [pasted, setPasted] = useState("");
  const [busy, setBusy] = useState<"file" | "ai" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  // The review form.
  const [school, setSchool] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [stated, setStated] = useState("");
  const [rows, setRows] = useState<PlanRow[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [readBy, setReadBy] = useState<"text" | "ai">("text");
  /** Bumped by every new file or request, so a late reply can't overwrite a newer choice. */
  const latest = useRef(0);
  const ref = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<Element | null>(document.activeElement);

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("h2")?.focus();
    const prev = returnFocus.current;
    return () => (prev as HTMLElement | null)?.focus?.();
  }, []);
  useEffect(() => { ref.current?.querySelector<HTMLElement>("h2")?.focus(); }, [stage]);

  function begin() {
    setErr(null);
    setBusy(null);
    return ++latest.current;
  }

  function review(read: PlanRead, by: "text" | "ai") {
    setSchool((s) => read.school || s);
    setName((n) => read.name || n);
    setStated(read.statedTotal !== undefined ? String(read.statedTotal) : "");
    setRows(read.rows.length ? read.rows : [blankRow()]);
    setReadBy(by);
    setErrors([]);
    setStage("review");
  }

  /** Text read from a file or pasted: straight to the review when it found enough courses. */
  function takeText(file: string, text: string, read: PlanRead) {
    setSource({ file, text, read });
    if (!text.trim()) return setErr("No text was found in it. If it is a scan, upload a photo or screenshot of the course list instead.");
    if (!needsAi(read)) review(read, "text");
  }

  async function choose(file: File | undefined) {
    if (!file) return;
    const id = begin();
    setSource(null);
    setBusy("file");
    try {
      const got = await readPlanFile(file);
      if (id !== latest.current) return;
      if (got.kind === "image") setSource({ file: file.name, image: got });
      else takeText(file.name, got.text, got.kind === "table" ? parsePlanTable(got.cells) : parsePlanText(got.text));
    } catch (e) {
      if (id === latest.current) setErr(`${file.name} couldn't be read: ${e instanceof Error ? e.message : String(e)}. Try another format, or paste the text.`);
    } finally {
      if (id === latest.current) setBusy(null);
    }
  }

  async function readWithAi() {
    if (!source || busy) return;
    const id = begin();
    setBusy("ai");
    try {
      const reply = "image" in source
        ? await complete(PLAN_SYSTEM, PLAN_IMAGE_PROMPT, { ...aiChoice(data.settings), image: source.image.image, timeoutMs: 120_000 })
        : await complete(PLAN_SYSTEM, planTextPrompt(source.text), { ...aiChoice(data.settings), timeoutMs: 120_000 });
      if (id !== latest.current) return;
      const read = parsePlanReply(reply, "text" in source ? source.text : undefined);
      if ("error" in read) setErr(`${provider} didn't find a course list: ${read.error} Try a clearer file, or paste the courses.`);
      else review(read, "ai");
    } catch (e) {
      if (id === latest.current) setErr(`Couldn't read it with ${provider}: ${e instanceof CoachError ? e.message : "unexpected error"}. Try again, or paste the text instead.`);
    } finally {
      if (id === latest.current) setBusy(null);
    }
  }

  const edit = (i: number, patch: Partial<PlanRow>) => {
    // An edited row has been looked at: its reading flags go; the checks below run again.
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch, flags: [] } : r)));
    setErrors([]);
  };
  const shown = finishRows(rows);
  const statedTotal = stated.trim() && Number(stated) > 0 ? Number(stated) : undefined;
  const total = totalCheck(rows, statedTotal);
  const flagged = shown.filter((r) => r.flags.length).length;

  function create() {
    const built = buildImportedDegree(data, {
      school, name, programCode: code, rows,
      sourceText: source && "text" in source ? source.text : `Read from the picture ${source?.file ?? ""} by ${provider}.`,
    }, today);
    if (!built.pack) {
      setErrors(built.errors);
      window.setTimeout(() => ref.current?.querySelector<HTMLElement>("[data-errors]")?.focus());
      return;
    }
    dispatch({ t: "addDegreePack", pack: built.pack });
    onSaved(built.pack);
    onClose();
  }

  // No close on a click outside: it would throw away the review.
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    if (e.key === "Tab" && ref.current) {
      const f = [...ref.current.querySelectorAll<HTMLElement>("button, input, textarea")].filter((x) => !x.hasAttribute("disabled"));
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current.querySelector("h2"))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };

  const text = source && "text" in source ? source : null;
  const image = source && "image" in source ? source.image : null;

  return (
    <div className="overlay">
      <div className="dialog wide" role="dialog" aria-modal="true" aria-labelledby="dpi-title" ref={ref} onKeyDown={onKey}
        onPaste={(e) => {
          if (stage !== "source") return;
          const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
          if (file) { e.preventDefault(); void choose(file); }
        }}>
        <h2 id="dpi-title" tabIndex={-1}>{stage === "source" ? "Upload your degree plan" : "Check the courses"}</h2>

        {stage === "source" ? (
          <>
            <p className="muted small">
              Use your school's degree plan, program map or course list. The file is read on this computer and isn't kept; only its
              text is saved with the degree. Nothing is sent anywhere unless you press a button naming {provider}.
            </p>
            <label className="block">
              <span className="label">Plan file: PDF, Word (.docx), Excel (.xlsx), CSV, text, or a PNG or JPEG photo</span>
              <input type="file" accept={PLAN_ACCEPT} onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            <label className="block">
              <span className="label">Or paste the plan's text (or press Ctrl+V on a screenshot)</span>
              <textarea rows={6} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder={"Fall Semester\nCS 101  Introduction to Programming  3"} />
            </label>
            <div className="row">
              <button type="button" className="btn" onClick={() => { begin(); takeText("pasted text", pasted, parsePlanText(pasted)); }}>Read pasted text</button>
            </div>
            {busy === "file" && <p className="muted small" role="status">Reading the file…</p>}
            {text && text.text.trim() && needsAi(text.read) && (
              <div className="banner warn" role="status">
                <p>
                  Found {text.read.rows.length === 0 ? "no courses" : text.read.rows.length === 1 ? "only 1 course" : `only ${text.read.rows.length} courses`} in {text.file}.
                  {" "}{provider} can read the text instead: pressing the button sends the text (not the file) to {provider}, the AI provider chosen in Settings.
                </p>
                <div className="row">
                  <button type="button" className="btn primary" aria-disabled={busy !== null} onClick={readWithAi}>{busy === "ai" ? "Reading…" : `Read the text with ${provider}`}</button>
                  <button type="button" className="btn" onClick={() => review(text.read, "text")}>{text.read.rows.length ? "Review what was found" : "Type the courses in"}</button>
                </div>
              </div>
            )}
            {image && (
              <>
                <img className="report-shot" src={image.url} alt={`Chosen degree plan picture ${source!.file}`} />
                <div className="row">
                  {/* aria-disabled, not disabled: a disabled button drops focus out of the dialog. */}
                  <button type="button" className="btn primary" aria-disabled={busy !== null} onClick={readWithAi}>{busy === "ai" ? "Reading picture…" : `Read picture with ${provider}`}</button>
                  <button type="button" className="btn" onClick={() => { begin(); setSource(null); }}>Remove picture</button>
                </div>
                <div className="muted small">A picture can only be read by the AI provider: pressing Read sends this image to {provider}, the one chosen in Settings.</div>
              </>
            )}
            {err && <div className="banner error" role="alert">{err}</div>}
            <div className="actions">
              <button type="button" className="btn" onClick={onClose}>Cancel</button>
            </div>
          </>
        ) : (
          <>
            <p className="muted small">
              {readBy === "ai" ? `Read by ${provider}` : "Read from the text"} of {source?.file ?? "the plan"}. Check every course, fix what's wrong, then create the degree.
              Courses under a term heading get that term's number; every heading groups the degree plan.
            </p>
            <div className="form-row">
              <label><span className="label">School</span><input value={school} onChange={(e) => { setSchool(e.target.value); setErrors([]); }} /></label>
              <label><span className="label">Degree program</span><input value={name} onChange={(e) => { setName(e.target.value); setErrors([]); }} /></label>
            </div>
            <div className="form-row">
              <label><span className="label">Program code (optional)</span><input value={code} onChange={(e) => setCode(e.target.value)} /></label>
              <label><span className="label">Total credits the plan states (optional)</span><input type="number" min={0} step="any" value={stated} onChange={(e) => setStated(e.target.value)} /></label>
            </div>
            <p className="small" role="status">
              <span className="num">{rows.length}</span> courses · <span className="num">{total.sum}</span> credits
              {flagged > 0 && <> · <span className="num">{flagged}</span> marked to check</>}
            </p>
            {total.differs && (
              <div className="banner warn">The courses add up to {total.sum} credits, but the plan states {statedTotal}. Look for a missing or repeated course, or a credit count read wrong. Electives you still choose may explain it.</div>
            )}
            <div className="table-wrap plan-review">
              <table className="report-table plan-table">
                <thead>
                  <tr>
                    <th scope="col">#</th><th scope="col">Code</th><th scope="col">Title</th><th scope="col">Credits</th>
                    <th scope="col">Term or section</th><th scope="col">Elective</th><th scope="col"><span className="sr-only">Row actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const flags = shown[i].flags;
                    const n = i + 1;
                    return (
                      <tr key={i} className={flags.length ? "flagged" : undefined}>
                        <td className="num">{n}{flags.length > 0 && <span className="pill">check</span>}</td>
                        <td><input aria-label={`Code, row ${n}`} value={r.code} onChange={(e) => edit(i, { code: e.target.value })} /></td>
                        <td>
                          <input aria-label={`Title, row ${n}`} value={r.title} onChange={(e) => edit(i, { title: e.target.value })} />
                          {flags.length > 0 && <div className="small plan-flags">{flags.join("; ")}</div>}
                        </td>
                        <td><input aria-label={`Credits, row ${n}`} type="number" min={0} max={30} step="any" value={r.credits ?? ""}
                          onChange={(e) => edit(i, { credits: e.target.value === "" ? null : Number(e.target.value) })} /></td>
                        {/* Suggests the other rows' headings, not an echo of what's being typed here. */}
                        <td><Combobox aria-label={`Term or section, row ${n}`} listLabel="Terms and sections" value={r.group}
                          options={rows.flatMap((x, j) => (j !== i && x.group ? [x.group] : []))} onChange={(group) => edit(i, { group })} /></td>
                        <td><input type="checkbox" aria-label={`Elective, row ${n}`} checked={r.elective} onChange={(e) => edit(i, { elective: e.target.checked })} /></td>
                        <td className="plan-row-actions">
                          <button type="button" className="btn small" aria-label={`Move row ${n} up`} title="Move up" aria-disabled={i === 0} onClick={() => setRows((rs) => moveRow(rs, i, -1))}>↑</button>
                          <button type="button" className="btn small" aria-label={`Move row ${n} down`} title="Move down" aria-disabled={i === rows.length - 1} onClick={() => setRows((rs) => moveRow(rs, i, 1))}>↓</button>
                          <button type="button" className="btn small danger" aria-label={`Remove row ${n}${r.code ? ` (${r.code})` : ""}`} title="Remove" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>✕</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="row">
              <button type="button" className="btn small" onClick={() => setRows((rs) => [...rs, blankRow()])}>Add course</button>
            </div>
            {errors.length > 0 && (
              <div className="banner error" role="alert" tabIndex={-1} data-errors>
                <ul>{errors.map((e) => <li key={e}>{e}</li>)}</ul>
              </div>
            )}
            <div className="actions">
              <button type="button" className="btn" onClick={() => { begin(); setStage("source"); }}>Back</button>
              <button type="button" className="btn" onClick={onClose}>Cancel</button>
              <button type="button" className="btn primary" onClick={create}>Create degree</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
