import { useEffect, useMemo, useRef, useState } from "react";
import { lastUsedTrack, newId } from "../../core/data";
import { nextChapter } from "../../core/courses";
import { loadPack } from "../../core/packs";
import type { ReportMatch } from "../../core/scoreReport";
import { daysBetween, localDay } from "../../core/dates";
import { suggestConfidence, trackSources } from "../../core/sources";
import { ENTRY_TYPES, isCoursePack, type Confidence, type EntryType, type LogEntry, type ReadinessCheck } from "../../core/types";
import { xpByEntry } from "../../core/xp";
import { currentConfidence } from "../../core/confidence";
import { reducer } from "../../core/data";
import { useApp } from "../state";
import { useCelebrate } from "../useCelebrate";
import { ScoreReportImport } from "./ScoreReportImport";
import { Select } from "./Select";
import { topicName, topicOptions } from "./TopicOptions";

const TYPE_LABEL: Record<EntryType, string> = {
  read: "Reading", video: "Video", lab: "Lab", "practice-exam": "Practice exam", flashcards: "Flashcards", quiz: "Quiz", other: "Other",
};

const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  return `${localDay(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

export function LogModal() {
  const { data, active, today, logOpen, closeLog } = useApp();
  const run = useCelebrate();
  const pre = logOpen ?? {};
  // The track asked for (a card, a topic, an edit), else the last one logged.
  const [trackId, setTrackId] = useState(() => pre.trackId ?? lastUsedTrack(data)!.id);
  const track = data.tracks.find((t) => t.id === trackId)!;
  const pack = loadPack(track.packId, data.customPacks);
  const course = isCoursePack(pack);
  // A course has no practice exams.
  const types = course ? ENTRY_TYPES.filter((t) => t !== "practice-exam") : ENTRY_TYPES;
  const sources = trackSources(data, track.id);
  const editing = !!pre.editing;
  const [type, setType] = useState<EntryType>(() => {
    const t = pre.type ?? data.settings.lastEntryType;
    return types.includes(t) ? t : "read";
  });
  const [minutes, setMinutes] = useState(String(pre.minutes ?? data.settings.lastMinutes));
  const [subs, setSubs] = useState<string[]>(pre.subtopicIds ?? []);
  const [search, setSearch] = useState("");
  const [sourceId, setSourceId] = useState(pre.sourceId ?? "");
  const [note, setNote] = useState(pre.note ?? "");
  const [when, setWhen] = useState(toLocalInput(pre.at ?? new Date().toISOString()));
  const [score, setScore] = useState(pre.score !== undefined ? String(pre.score) : "");
  const [examLabel, setExamLabel] = useState(pre.examLabel ?? "");
  const [domainScores, setDomainScores] = useState<Record<string, string>>(
    Object.fromEntries(Object.entries(pre.domainScores ?? {}).map(([k, v]) => [k, String(v)])),
  );
  /** The last score report imported into the form. */
  const [report, setReport] = useState<ReportMatch | null>(null);
  const [minErr, setMinErr] = useState<string | null>(null);
  const [whenErr, setWhenErr] = useState<string | null>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const isLate = !!when && !Number.isNaN(new Date(when).getTime()) && daysBetween(localDay(new Date(when)), today) > 1;
  const [saved, setSaved] = useState<{ xp: number; suggestions: { domainId: string; pct: number; level: number }[]; check?: ReadinessCheck } | null>(null);
  const firstRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<Element | null>(document.activeElement);

  useEffect(() => {
    firstRef.current?.focus();
    const prev = returnFocus.current;
    return () => (prev as HTMLElement | null)?.focus?.();
  }, []);

  const isExam = type === "practice-exam";
  const scoreBad = isExam && !isCoursePack(pack) && score.trim() !== "" && !(Number(score) >= 0 && Number(score) <= pack.scoreScale);
  useEffect(() => {
    if (type !== "practice-exam" || editing) return;
    const exam = sources.find((s) => s.kind === "practice-exam");
    if (exam) setSourceId((cur) => cur || exam.id);
  }, [type, editing, data.sources, track.id]);

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return pack.subtopics.filter((s) => !subs.includes(s.id) && (s.id.startsWith(q) || s.text.toLowerCase().includes(q))).slice(0, 8);
  }, [search, subs, pack]);

  /** Topics, source and exam results belong to one track: changing the track clears them. */
  function changeTrack(id: string) {
    const next = data.tracks.find((t) => t.id === id)!;
    if (isCoursePack(loadPack(next.packId, data.customPacks)) && type === "practice-exam") setType("read");
    setTrackId(id);
    setSubs([]);
    setSearch("");
    setSourceId("");
    setScore("");
    setExamLabel("");
    setDomainScores({});
    setReport(null);
  }

  function validMinutes(): number | null {
    const m = Number(minutes);
    if (!Number.isFinite(m) || m <= 0 || m > 24 * 60) {
      setMinErr("Enter minutes between 1 and 1440.");
      return null;
    }
    return Math.round(m);
  }

  function validWhen(): Date | null {
    const d = new Date(when);
    if (!when || Number.isNaN(d.getTime())) {
      setWhenErr("Enter a date and time.");
      return null;
    }
    if (d.getTime() > Date.now() + 60_000) {
      setWhenErr("That's in the future. Log sessions once they've happened.");
      return null;
    }
    return d;
  }

  function submit() {
    const m = validMinutes();
    const at = validWhen();
    if (m === null || at === null || scoreBad) return;
    // Older than yesterday: counts for coverage and XP but not streaks or quests (no back-filling streak gaps).
    const late = daysBetween(localDay(at), today) > 1;
    const ds: Record<string, number> = {};
    for (const [k, v] of Object.entries(domainScores)) {
      const n = Number(v);
      if (v.trim() !== "" && Number.isFinite(n)) ds[k] = Math.max(0, Math.min(100, n));
    }
    const e: LogEntry = {
      id: editing && pre.id ? pre.id : newId(),
      at: at.toISOString(),
      trackId: track.id,
      type,
      minutes: m,
      subtopicIds: subs,
      ...(sourceId ? { sourceId } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(isExam && score.trim() !== "" && Number.isFinite(Number(score)) ? { score: Number(score) } : {}),
      ...(!isExam && pre.score !== undefined && type === pre.type ? { score: pre.score } : {}),
      ...(isExam && examLabel.trim() ? { examLabel: examLabel.trim() } : {}),
      ...(isExam && Object.keys(ds).length ? { domainScores: ds } : {}),
      ...(pre.backfill || late ? { backfill: true } : {}),
    };
    const action = editing ? ({ t: "editEntry", e } as const) : ({ t: "addEntry", e } as const);
    const after = reducer(data, action);
    const xp = xpByEntry(after).get(e.id) ?? 0;
    run(action);
    const suggestions = Object.entries(ds)
      .map(([domainId, pct]) => ({ domainId, pct, level: suggestConfidence(pct) }));
    // A practice exam checks the readiness estimate: show what it predicted beside the result.
    const check = after.tracks.find((t) => t.id === track.id)?.readinessCheck;
    const checked = isExam && check?.entryId === e.id ? check : undefined;
    setSaved({ xp, suggestions, ...(checked ? { check: checked } : {}) });
    if (!suggestions.length && !checked) closeTimer.current = window.setTimeout(closeLog, 900);
  }

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  function applySuggestion(domainId: string, level: number) {
    const at = new Date().toISOString();
    for (const s of pack.subtopics.filter((x) => x.domainId === domainId)) {
      if (currentConfidence(data, track.id, s.id) !== level) run({ t: "setConfidence", ev: { at, trackId: track.id, subtopicId: s.id, value: level as Confidence } });
    }
    setSaved((cur) => cur && { ...cur, suggestions: cur.suggestions.filter((x) => x.domainId !== domainId) });
  }

  function fillFromReport(match: ReportMatch) {
    setDomainScores(Object.fromEntries(Object.entries(match.domainScores).map(([k, v]) => [k, String(v)])));
    // A score typed by hand stays; an empty field, or one an earlier import filled, takes the report's.
    setScore((cur) => (cur.trim() === "" || cur === String(report?.score) ? String(match.score) : cur));
    setReport(match);
  }

  const reportFrom = report?.workedOut ? "worked out from the categories, weighted by questions" : "as the report states it";

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") closeLog();
    if (e.key === "Tab" && dialogRef.current) {
      const f = dialogRef.current.querySelectorAll<HTMLElement>("button:not(:disabled), input, textarea");
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && closeLog()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="log-title" ref={dialogRef} onKeyDown={onKey}>
        <h2 id="log-title">{editing ? "Edit session" : "Log a study session"}</h2>
        {saved ? (
          <div className="saved">
            <div className="xp-pop">+{saved.xp} XP</div>
            {saved.check && (
              <p role="status">
                Readiness check: the estimate was <span className="num">{saved.check.predicted}%</span>, the practice exam
                scored <span className="num">{saved.check.actual}%</span>.{" "}
                {saved.check.offset === 0
                  ? "Your ratings and quizzes matched it, so the estimate needs no correction."
                  : `From now on the estimate adjusts your ratings and quiz scores ${saved.check.offset > 0 ? "up" : "down"} ${Math.abs(saved.check.offset)} points.`}
              </p>
            )}
            {saved.suggestions.length > 0 && (
              <>
                <p>Apply suggested confidence from your domain scores? This sets every topic in the domain.</p>
                <ul className="suggest">
                  {saved.suggestions.map((s) => (
                    <li key={s.domainId}>
                      <span className="grow">{s.domainId}.0 {pack.domains.find((d) => d.id === s.domainId)?.name}: {s.pct}% → {s.level}/5</span>
                      <button className="btn small" onClick={() => applySuggestion(s.domainId, s.level)}>Apply {s.level}/5</button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <button className="btn primary" onClick={closeLog}>Close</button>
          </div>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
            {/* An edit keeps the track the session was logged on. */}
            <Select label="Track" className="block" value={track.id} disabled={editing} onChange={changeTrack}
              options={[
                ...(active.some((a) => a.track.id === track.id) ? [] : [{ value: track.id, label: pack.name }]),
                ...active.map((a) => ({ value: a.track.id, label: a.pack.name })),
              ]} />
            <div className="form-row">
              <Select label="Type" ref={firstRef} value={type} onChange={setType} options={types.map((t) => ({ value: t, label: TYPE_LABEL[t] }))} />
              <label>
                <span className="label">Minutes</span>
                <input inputMode="numeric" value={minutes} onChange={(e) => { setMinutes(e.target.value); setMinErr(null); }} onBlur={validMinutes} aria-invalid={!!minErr} aria-describedby="min-err" />
              </label>
              <label>
                <span className="label">When</span>
                <input type="datetime-local" value={when} max={toLocalInput(new Date().toISOString())} onChange={(e) => { setWhen(e.target.value); setWhenErr(null); }} onBlur={validWhen} aria-invalid={!!whenErr} aria-describedby="when-err" />
              </label>
            </div>
            {minErr && <div id="min-err" className="field-err">{minErr}</div>}
            {whenErr && <div id="when-err" className="field-err">{whenErr}</div>}
            {isLate && !whenErr && <div className="muted small">Sessions older than yesterday count toward topics and XP, but not streaks or quests.</div>}

            {isCoursePack(pack) ? (
              <div>
                <Select label="Chapters" className="block" value="" onChange={(id) => id && !subs.includes(id) && setSubs([...subs, id])}
                  options={[
                    { value: "", label: "Add a chapter" },
                    ...topicOptions(pack, (id) => (subs.includes(id) ? " (added)" : id === nextChapter(pack, track)?.id ? " (next)" : "")),
                  ]} />
                <div className="chips">
                  {subs.map((id) => (
                    <span key={id} className="chip">{topicName(pack, id)}<button type="button" aria-label={`Remove ${topicName(pack, id)}`} onClick={() => setSubs(subs.filter((x) => x !== id))}>×</button></span>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <label className="block">
                  <span className="label">Topics</span>
                  <div className="chips">
                    {subs.map((id) => (
                      <span key={id} className="chip">{id}<button type="button" aria-label={`Remove ${id}`} onClick={() => setSubs(subs.filter((x) => x !== id))}>×</button></span>
                    ))}
                  </div>
                  <input
                    value={search}
                    placeholder="Type a number like 2.8 or a word like VPN"
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && matches[0]) { e.preventDefault(); setSubs([...subs, matches[0].id]); setSearch(""); }
                    }}
                  />
                </label>
                {matches.length > 0 && (
                  <ul className="matches" role="listbox" aria-label="Matching topics">
                    {matches.map((m) => (
                      <li key={m.id}><button type="button" onClick={() => { setSubs([...subs, m.id]); setSearch(""); }}><b>{m.id}</b> {m.text}</button></li>
                    ))}
                  </ul>
                )}
              </>
            )}

            <Select label="Source" className="block" value={sourceId} onChange={setSourceId}
              options={[{ value: "", label: "None" }, ...sources.map((s) => ({ value: s.id, label: s.name }))]} />

            {isExam && !isCoursePack(pack) && (
              <fieldset className="exam">
                <legend>Practice exam results</legend>
                <ScoreReportImport key={track.id} pack={pack} onFill={fillFromReport} />
                <div className="form-row">
                  <label>
                    <span className="label">Exam</span>
                    <input value={examLabel} placeholder="A, B, C, D" onChange={(e) => setExamLabel(e.target.value)} />
                  </label>
                  <label>
                    <span className="label">Overall score (of {pack.scoreScale})</span>
                    <input inputMode="numeric" value={score} onChange={(e) => setScore(e.target.value)} aria-invalid={scoreBad} />
                    {pack.passingScore !== undefined && <span className="muted small">Passing: {pack.passingScore}</span>}
                    {scoreBad && <span className="field-err">Enter 0 to {pack.scoreScale}.</span>}
                  </label>
                </div>
                {report && (
                  <div className="muted small">
                    {score === String(report.score)
                      ? `Overall score ${reportFrom}: ${report.overallPct}%.`
                      : `Your own overall score is kept. The report's, ${reportFrom}, is ${report.overallPct}% (${report.score}).`}
                  </div>
                )}
                <div className="domain-scores">
                  {pack.domains.map((d) => (
                    <label key={d.id}>
                      <span className="label">{d.id}.0 {d.name} %</span>
                      <input inputMode="numeric" value={domainScores[d.id] ?? ""} onChange={(e) => setDomainScores({ ...domainScores, [d.id]: e.target.value })} />
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            <label className="block">
              <span className="label">Note (optional)</span>
              <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>

            <div className="actions">
              <button type="button" className="btn" onClick={closeLog}>Cancel</button>
              <button type="submit" className="btn primary">{editing ? "Save changes" : "Log session"}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
