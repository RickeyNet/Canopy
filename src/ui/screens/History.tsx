import { useState } from "react";
import { localDay } from "../../core/dates";
import { scoreTrend, trackEntries, trackSources } from "../../core/sources";
import type { LogEntry } from "../../core/types";
import { ActivityHeatmap } from "../components/ActivityHeatmap";
import { ScoreTable, ScoreTrend } from "../components/ScoreTrend";
import { isCertPack } from "../../core/types";
import { topicName } from "../components/TopicOptions";
import { useGoal } from "../state";
import { Tip } from "../components/Tip";
import { QuizPanel } from "../components/QuizPanel";
import { sessionForEntry } from "../../core/testSession";
import type { TestSession } from "../../core/types";

const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export function History() {
  const { data, track, pack, xpMap, dispatch, openLog } = useGoal();
  const [confirm, setConfirm] = useState<LogEntry | null>(null);
  // A past practice test reopened for review.
  const [review, setReview] = useState<TestSession | null>(null);
  const sorted = trackEntries(data, track.id).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const byDay = new Map<string, LogEntry[]>();
  for (const e of sorted) {
    const d = localDay(e.at);
    byDay.set(d, [...(byDay.get(d) ?? []), e]);
  }
  const sourceName = (id?: string) => data.sources.find((s) => s.id === id)?.name;
  const examSources = isCertPack(pack) ? trackSources(data, track.id).filter((s) => s.kind === "practice-exam") : [];

  return (
    <div className="page">
      <header className="page-head">
        <h1>History</h1>
        <Tip id="history" />
        <p className="muted">Sessions on {pack.name}</p>
      </header>

      <ActivityHeatmap />

      {examSources.map((src) => (
        <section key={src.id} className="card">
          <h2>{src.name}: score trend</h2>
          <ScoreTrend source={src} />
          {scoreTrend(data, src.id).length > 0 && <ScoreTable source={src} />}
        </section>
      ))}

      {!sorted.length && (
        <section className="card empty">
          <p>No sessions yet. Log your first one to start earning XP.</p>
          <button className="btn primary" onClick={() => openLog({ trackId: track.id })}>Log session</button>
        </section>
      )}

      {[...byDay.entries()].map(([day, es]) => (
        <section key={day} className="card day">
          <h2>{day} <span className="muted small">{es.reduce((s, e) => s + e.minutes, 0)} min · {es.reduce((s, e) => s + (xpMap.get(e.id) ?? 0), 0)} XP</span></h2>
          <ul className="entries">
            {es.map((e) => (
              <li key={e.id}>
                <span className="muted small time">{fmtTime(e.at)}</span>
                <span className="grow">
                  <b>{e.type}</b> {e.minutes} min
                  {e.subtopicIds.length > 0 && <span className="mono"> [{e.subtopicIds.map((id) => topicName(pack, id)).join(", ")}]</span>}
                  {e.score !== undefined && <> · score {e.score}</>}
                  {sourceName(e.sourceId) && <span className="muted"> · {sourceName(e.sourceId)}</span>}
                  {e.backfill && <span className="pill">backfill</span>}
                  {e.note && <div className="muted small">{e.note}</div>}
                </span>
                <span className="xp">+{xpMap.get(e.id) ?? 0}</span>
                {e.type === "quiz" && sessionForEntry(data.testHistory, e.id) && (
                  <button className="btn small" onClick={() => setReview(sessionForEntry(data.testHistory, e.id)!)}>Review test</button>
                )}
                <button className="btn small" onClick={() => openLog({ ...e, editing: true })}>Edit</button>
                <button className="btn small danger" onClick={() => setConfirm(e)}>Delete</button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {review && <QuizPanel pack={pack} track={track} start={{ kind: "review", session: review }} onClose={() => setReview(null)} />}

      {confirm && (
        <div className="overlay">
          <div className="dialog small" role="alertdialog" aria-modal="true" aria-labelledby="del-title">
            <h2 id="del-title">Delete this session?</h2>
            <p>{confirm.type}, {confirm.minutes} min on {localDay(confirm.at)} ({xpMap.get(confirm.id) ?? 0} XP). Your XP, streak and quests will update.</p>
            <div className="actions">
              <button className="btn" autoFocus onClick={() => setConfirm(null)}>Keep it</button>
              <button className="btn danger" onClick={() => { dispatch({ t: "deleteEntry", id: confirm.id }); setConfirm(null); }}>Delete session</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
