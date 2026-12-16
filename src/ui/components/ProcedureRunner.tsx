/** One procedure's run: a checkbox per step, J/K or arrows to move, each check celebrated. */
import { useEffect, useRef, useState } from "react";
import { nextUnchecked, plainText, progress } from "../../core/procedures";
import type { Procedure } from "../../core/types";
import { useApp } from "../state";
import { useCelebrate } from "../useCelebrate";
import { ConfirmDialog } from "./ConfirmDialog";
import { InlineMarkdown, Markdown } from "./Markdown";
import { usePrefersReducedMotion } from "./MatrixRain";

const GLOW_MS = 1200;

export function ProcedureRunner({ procedure: p, onBack }: { procedure: Procedure; onBack: () => void }) {
  const { data, dispatch } = useApp();
  const run = useCelebrate();
  const { done, total, next } = progress(p);
  const finished = next < 0;
  const reduceMotion = usePrefersReducedMotion();
  /** Checked steps the user has opened to reread. */
  const [shown, setShown] = useState<number[]>([]);
  const [resetting, setResetting] = useState(false);
  const [glow, setGlow] = useState<number | "done">();
  const glowTimer = useRef<number>(undefined);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const doneRef = useRef<HTMLDivElement>(null);
  /** Where focus goes once the check has rendered: a step, or the done banner. */
  const moveTo = useRef<number | "done" | null>(null);

  function show(index: number) {
    const box = boxes.current[index];
    const step = box?.closest("li");
    if (!box || !step) return;
    box.focus({ preventScroll: true });
    // A step taller than the window is shown from its top.
    step.scrollIntoView({ block: step.offsetHeight > window.innerHeight * 0.6 ? "start" : "nearest", behavior: reduceMotion ? "auto" : "smooth" });
  }

  // Opening a part-done procedure lands on the step to do next.
  useEffect(() => {
    if (next >= 0) show(next);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(glowTimer.current);
    };
  }, []);

  useEffect(() => {
    const to = moveTo.current;
    moveTo.current = null;
    if (to === "done") {
      doneRef.current?.focus({ preventScroll: true });
      doneRef.current?.scrollIntoView({ block: "nearest" });
    } else if (to !== null) show(to);
  }, [p]);

  function onKey(e: KeyboardEvent) {
    const t = e.target as HTMLElement;
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("[role=dialog], [role=alertdialog]")) return;
    if (t.closest("textarea, [role=combobox], input:not([type=checkbox]), pre")) return;
    const key = e.key.toLowerCase();
    // Arrows only take over inside the steps (or with nothing focused), so they still scroll elsewhere.
    const arrows = t === document.body || !!t.closest(".steps");
    const by = key === "j" || (arrows && key === "arrowdown") ? 1 : key === "k" || (arrows && key === "arrowup") ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    const list = boxes.current.filter((b) => b !== null);
    const at = list.findIndex((b) => b.closest("li")!.contains(document.activeElement));
    const to = at < 0 ? Math.max(0, list.findIndex((b) => !b.checked)) : Math.min(list.length - 1, Math.max(0, at + by));
    show(boxes.current.indexOf(list[to]));
  }

  function toggle(index: number, checked: boolean) {
    run({ t: "checkStep", id: p.id, index, checked, at: new Date().toISOString() });
    setShown((s) => s.filter((i) => i !== index));
    if (!checked) return;
    const after = nextUnchecked(p.steps.map((s, i) => (i === index ? { ...s, checkedAt: "now" } : s)), index);
    moveTo.current = after < 0 ? "done" : after;
    if (!data.settings.celebrate || !reduceMotion) return;
    setGlow(after < 0 ? "done" : index);
    window.clearTimeout(glowTimer.current);
    glowTimer.current = window.setTimeout(() => setGlow(undefined), GLOW_MS);
  }

  return (
    <div className="page">
      <header className="page-head">
        <button className="link back" onClick={onBack}>Back to procedures</button>
        <h1>{p.name}</h1>
        {p.path && <span className="muted small procedure-path">{p.path}</span>}
      </header>
      <div className="run-status card">
        <span className="num" role="status">{finished ? `All ${total} steps done` : `Step ${next + 1} of ${total}`}</span>
        <span className="bar grow" role="progressbar" aria-label="Steps done" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
          <span style={{ width: `${(100 * done) / total}%` }} />
        </span>
        <span className="muted small">Space checks · J/K moves</span>
        {p.path && <button className="btn small" onClick={() => dispatch({ t: "toggleProcedureView", id: p.id })}>View as note</button>}
        <button className="btn small" disabled={!done} onClick={() => setResetting(true)}>Reset run</button>
      </div>
      {p.intro && <section className="card"><Markdown text={p.intro} /></section>}
      <ol className="steps">
        {p.steps.map((s, i) => {
          const checked = !!s.checkedAt;
          const open = !checked || shown.includes(i);
          return (
            <li key={i} className={`card step${checked ? " done" : ""}${i === next ? " current" : ""}${glow === i ? " glow" : ""}`}>
              <div className="step-head">
                <input type="checkbox" ref={(el) => { boxes.current[i] = el; }} checked={checked}
                  aria-label={`Step ${i + 1}: ${plainText(s.title)}`} onChange={(e) => toggle(i, e.target.checked)} />
                <span className="num muted" aria-hidden="true">{i + 1}.</span>
                <div className="step-title"><InlineMarkdown text={s.title} /></div>
                {checked && (
                  <button className="btn small" aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} step ${i + 1}`}
                    onClick={() => setShown((x) => (open ? x.filter((n) => n !== i) : [...x, i]))}>{open ? "Hide" : "Show"}</button>
                )}
              </div>
              {open && s.body && <Markdown text={s.body} />}
            </li>
          );
        })}
      </ol>
      {finished && (
        <div ref={doneRef} tabIndex={-1} className={`card run-done${glow === "done" ? " glow" : ""}`}>
          <h2>Procedure complete</h2>
          <p>All {total} steps are checked. Reset the run to start again.</p>
          <button className="btn" onClick={onBack}>Back to procedures</button>
        </div>
      )}
      {resetting && (
        <ConfirmDialog alert title={`Reset the run of ${p.name}?`} onCancel={() => setResetting(false)}>
          <p>All {done} checked {done === 1 ? "step is" : "steps are"} unchecked and their times cleared.</p>
          <div className="actions">
            <button className="btn" onClick={() => setResetting(false)}>Keep progress</button>
            <button className="btn danger" onClick={() => {
              dispatch({ t: "resetProcedure", id: p.id });
              setShown([]);
              setResetting(false);
              moveTo.current = 0;
            }}>Reset run</button>
          </div>
        </ConfirmDialog>
      )}
    </div>
  );
}
