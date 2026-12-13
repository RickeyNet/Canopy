import { useState } from "react";
import { newId } from "../../core/data";
import { backfillCourse, trackSources } from "../../core/sources";
import { isCoursePack, type Source, type SourceKind, type SourceSection } from "../../core/types";
import { ScoreTable, ScoreTrend } from "../components/ScoreTrend";
import { useGoal } from "../state";
import { Tip } from "../components/Tip";

const KINDS: { id: SourceKind; label: string }[] = [
  { id: "practice-exam", label: "Practice exams" },
  { id: "course", label: "Video course" },
  { id: "book", label: "Book" },
  { id: "lab-platform", label: "Lab platform" },
  { id: "other", label: "Other" },
];

function SectionEditor({ source }: { source: Source }) {
  const { pack, dispatch, today, data, openLog } = useGoal();
  const [name, setName] = useState("");
  const [subs, setSubs] = useState("");
  const [bfDate, setBfDate] = useState(today);
  const [bfMin, setBfMin] = useState("45");
  const [bfDone, setBfDone] = useState<string | null>(null);
  const sections = source.sections ?? [];
  const validIds = new Set(pack.subtopics.map((s) => s.id));
  const parsed = subs.split(/[\s,]+/).filter(Boolean);
  const bad = parsed.filter((x) => !validIds.has(x));
  const course = isCoursePack(pack);
  const outline = course ? "chapter list" : "blueprint";
  const hasBackfill = data.entries.some((e) => e.backfill && e.sourceId === source.id);

  const update = (secs: SourceSection[]) => dispatch({ t: "upsertSource", s: { ...source, sections: secs } });

  return (
    <div className="sections">
      {sections.length > 0 && (
        <ul className="entries">
          {sections.map((sec) => (
            <li key={sec.id}>
              <span className="grow">{sec.name} <span className="mono muted">[{sec.subtopicIds.join(", ")}]</span></span>
              {sec.done ? <span className="pill">done {sec.done}</span> : (
                <button className="btn small" onClick={() => {
                  update(sections.map((s) => (s.id === sec.id ? { ...s, done: today } : s)));
                  openLog({ trackId: source.trackId, type: "video", subtopicIds: sec.subtopicIds, sourceId: source.id, note: `${source.name}: ${sec.name}` });
                }}>Mark done</button>
              )}
              <button className="btn small" aria-label={`Remove section ${sec.name}`} onClick={() => update(sections.filter((s) => s.id !== sec.id))}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <form className="form-row" onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim() || bad.length) return;
        update([...sections, { id: newId(), name: name.trim(), subtopicIds: parsed }]);
        setName(""); setSubs("");
      }}>
        <label><span className="label">Section name</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label><span className="label">{course ? "Chapter ids" : "Blueprint topics"}</span><input value={subs} placeholder={course ? pack.subtopics.slice(0, 2).map((s) => s.id).join(", ") : "2.8, 2.9"} onChange={(e) => setSubs(e.target.value)} aria-invalid={bad.length > 0} /></label>
        <button className="btn" disabled={!name.trim() || bad.length > 0}>Add section</button>
      </form>
      {bad.length > 0 && <div className="field-err">Not in the {outline}: {bad.join(", ")}. Use ids like {pack.subtopics[0].id}.</div>}

      {source.kind === "course" && sections.length > 0 && (
        <div className="backfill">
          <h3>Already finished this course?</h3>
          <p className="muted small">Adds one past session per section. Marks those {course ? "chapters" : "topics"} as studied and gives one-time XP. It doesn't count toward your streak.</p>
          <div className="form-row">
            <label><span className="label">Finished on</span><input type="date" value={bfDate} max={today} onChange={(e) => setBfDate(e.target.value)} /></label>
            <label><span className="label">Minutes per section</span><input inputMode="numeric" value={bfMin} onChange={(e) => setBfMin(e.target.value)} /></label>
            <button className="btn primary" disabled={!(Number(bfMin) > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(bfDate) || bfDate > today} onClick={() => {
              dispatch({ t: "addEntries", es: backfillCourse(source, bfDate, Math.round(Number(bfMin))) });
              update(sections.map((s) => ({ ...s, done: s.done ?? bfDate })));
              setBfDone(`Added ${sections.length} past sessions.`);
            }}>{hasBackfill ? "Update backfill" : "Mark course finished"}</button>
          </div>
          {(!/^\d{4}-\d{2}-\d{2}$/.test(bfDate) || bfDate > today) && <div className="field-err">Pick the date you finished, today or earlier.</div>}
          {bfDone && <div className="banner">{bfDone}</div>}
        </div>
      )}
    </div>
  );
}

export function Sources() {
  const { data, dispatch, track, pack } = useGoal();
  const mine = trackSources(data, track.id);
  const missing = (pack.suggestedSources ?? []).filter((x) => !mine.some((s) => s.name === x.name));
  const [name, setName] = useState("");
  const [kind, setKind] = useState<SourceKind>("course");
  // A course has no practice exams.
  const course = isCoursePack(pack);
  const kinds = course ? KINDS.filter((k) => k.id !== "practice-exam") : KINDS;
  const [confirm, setConfirm] = useState<Source | null>(null);

  return (
    <div className="page">
      <header className="page-head">
        <h1>Study sources</h1>
        <Tip id="sources" />
        <p className="muted">Finishing a course section linked to your {course ? "chapters" : "topics"} updates your progress. For {pack.name}.</p>
      </header>
      {mine.map((s) => (
        <section key={s.id} className="card">
          <div className="row">
            <h2 className="grow">{s.name}</h2>
            <span className="pill">{KINDS.find((k) => k.id === s.kind)?.label}</span>
            <button className="btn small danger" onClick={() => setConfirm(s)}>Delete</button>
          </div>
          {s.kind === "practice-exam" ? (
            <>
              <p className="muted small">Log each attempt as a Practice exam session and fill in the per-domain percentages from the score report. Low domains move up your study list.</p>
              <ScoreTrend source={s} />
              {data.entries.some((e) => e.type === "practice-exam" && e.sourceId === s.id) && (
                <details className="score-table">
                  <summary>Show scores as a table</summary>
                  <ScoreTable source={s} />
                </details>
              )}
            </>
          ) : (
            <SectionEditor source={s} />
          )}
        </section>
      ))}
      {missing.length > 0 && (
        <section className="card">
          <h2>Suggested for {pack.name}</h2>
          <ul className="plain-list">
            {missing.map((x) => (
              <li key={x.name} className="row">
                <span className="grow">{x.name} <span className="pill">{KINDS.find((k) => k.id === x.kind)?.label}</span></span>
                <button className="btn small" aria-label={`Add ${x.name}`} onClick={() => dispatch({ t: "addSourceFromSuggestion", trackId: track.id, name: x.name })}>Add source</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="card">
        <h2>Add a source</h2>
        <form className="form-row" onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          dispatch({ t: "upsertSource", s: { id: newId(), trackId: track.id, kind, name: name.trim(), sections: [] } });
          setName("");
        }}>
          <label><span className="label">Name</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label><span className="label">Kind</span>
            <select value={kind} onChange={(e) => setKind(e.target.value as SourceKind)}>
              {kinds.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
          </label>
          <button className="btn primary" disabled={!name.trim()}>Add source</button>
        </form>
      </section>
      {confirm && (
        <div className="overlay">
          <div className="dialog small" role="alertdialog" aria-modal="true" aria-labelledby="ds-title">
            <h2 id="ds-title">Delete “{confirm.name}”?</h2>
            <p>Logged sessions stay in your history; they just lose the source label.</p>
            <div className="actions">
              <button className="btn" autoFocus onClick={() => setConfirm(null)}>Keep it</button>
              <button className="btn danger" onClick={() => { dispatch({ t: "deleteSource", id: confirm.id }); setConfirm(null); }}>Delete source</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
