/**
 * The exam readiness meter (core/readiness.ts) of a cert track: the estimate with its band and certainty, the topics
 * holding it back (each with Quiz me), and the full practice exam suggestion. Today's cert card and the top of
 * Blueprint show it.
 */
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  BAND_TEXT, CERTAINTY_TEXT, CLOSE_PCT, READY_PCT, type ExamSuggestion, type Readiness,
} from "../../core/readiness";
import type { CertPack, CertTrack } from "../../core/types";
import { useApp } from "../state";

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

/** The number, band, certainty and meter. */
export function ReadinessSummary({ r, track, pack }: { r: Readiness; track: CertTrack; pack: CertPack }) {
  const check = track.readinessCheck;
  return (
    <div className="readiness">
      <div className="label">Exam readiness</div>
      <div className="big">{r.pct}% <small>±{r.margin}</small></div>
      <div>
        <span className={`pill band-${r.band}`}>{BAND_TEXT[r.band]}</span>
        <span className="muted small"> {CERTAINTY_TEXT[r.certainty]}</span>
      </div>
      <div className="bar meter" role="meter" aria-label={`Exam readiness for ${pack.name}`} aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={r.pct} aria-valuetext={`${r.pct}%, ${BAND_TEXT[r.band]}, ${CERTAINTY_TEXT[r.certainty].toLowerCase()}`}>
        <span style={{ width: `${r.pct}%` }} />
        <i className="mark" style={{ left: `${CLOSE_PCT}%` }} aria-hidden />
        <i className="mark" style={{ left: `${READY_PCT}%` }} aria-hidden />
      </div>
      <div className="muted small">
        {r.certainty === "low"
          ? "Little evidence yet: rate topics, take quizzes or a full practice exam."
          : "Estimated from your ratings, quiz accuracy and practice exams."}
      </div>
      {check && (
        <div className="muted small">
          Last practice exam: predicted <span className="num">{check.predicted}%</span>, scored <span className="num">{check.actual}%</span>.
          {check.offset !== 0 && <> Ratings and quiz scores are adjusted <span className="num">{signed(check.offset)}</span> points.</>}
        </div>
      )}
    </div>
  );
}

/** The 3 topics holding the estimate back, each with Quiz me. */
export function HoldingBack({ r, pack, onQuiz }: { r: Readiness; pack: CertPack; onQuiz: (subtopicId: string) => void }) {
  const text = (id: string) => pack.subtopics.find((s) => s.id === id)?.text ?? id;
  return (
    <>
      <h3>Holding readiness back</h3>
      <ol className="next">
        {r.holdingBack.map((t) => (
          <li key={t.subtopicId}>
            <div className="grow">
              <div><b>{t.subtopicId}</b> {text(t.subtopicId)}</div>
              <div className="muted small">Mastery {Math.round(t.mastery)}% · costs {t.cost.toFixed(1)} points</div>
            </div>
            <button className="btn" aria-label={`Quiz me on ${t.subtopicId} ${text(t.subtopicId)}`} onClick={() => onQuiz(t.subtopicId)}>Quiz me</button>
          </li>
        ))}
      </ol>
    </>
  );
}

/** Take a full practice exam: why, where (a link), and how to import its results. */
export function ExamSuggestionBanner({ s, r, track }: { s: ExamSuggestion; r: Readiness; track: CertTrack }) {
  const { openLog } = useApp();
  const why = s.reason === "ready"
    ? `Your estimate is about ${r.pct}%. A full practice exam measures it properly, and Canopy corrects the estimate from the result.`
    : `It's been ${s.daysSince} days since your last practice exam. Take a full one to see where you are now; the estimate is corrected from the result.`;
  return (
    <div className="banner exam-suggest" role="status">
      <div><b>Take a full practice exam</b></div>
      <p>{why}</p>
      <ol className="suggest-steps">
        {s.steps.map((step) => <li key={step}>{step}</li>)}
      </ol>
      <div className="row">
        {s.source?.url && (
          <button type="button" className="btn" title={s.source.url} onClick={() => void openUrl(s.source!.url!)}>Open {s.source.name}</button>
        )}
        <button type="button" className="btn primary" onClick={() => openLog({ trackId: track.id, type: "practice-exam", minutes: 120 })}>Log practice exam</button>
      </div>
    </div>
  );
}
