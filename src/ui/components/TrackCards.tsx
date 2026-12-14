/** Today's card for one active track: a cert (countdown, pace, next topics) or a course (progress, next chapter). */
import { useRef, useState } from "react";
import type { Screen } from "../../App";
import { courseFinished, courseProgress, lastTicked, nextChapter, nextInPath } from "../../core/courses";
import { computePace, rankSubtopics } from "../../core/nextSteps";
import { isBundledPack } from "../../core/packs";
import { examSuggestion, readiness } from "../../core/readiness";
import type { CertPack, CertTrack, CoursePack } from "../../core/types";
import { COURSE_TROPHY_XP } from "../../core/xp";
import { useApp } from "../state";
import { useCelebrate } from "../useCelebrate";
import { QuizPanel } from "./QuizPanel";
import { ExamSuggestionBanner, HoldingBack, ReadinessSummary } from "./Readiness";

const PACE_TEXT = {
  "no-date": "No exam date set",
  passed: "Exam day has passed",
  ahead: "Ahead of pace",
  "on-pace": "On pace",
  behind: "Behind pace",
} as const;

/** `view` makes the track the viewed one and opens a screen about it. */
export function CertCard({ track, pack, view }: { track: CertTrack; pack: CertPack; view: (s: Screen) => void }) {
  const { data, today, openLog } = useApp();
  const pace = computePace(data, pack, track, today);
  const ranked = rankSubtopics(data, pack, track, today);
  const ready = readiness(data, pack, track, today);
  const suggest = examSuggestion(data, pack, track, today, ready);
  // A practice test on one topic holding readiness back (its Quiz me button).
  const [quiz, setQuiz] = useState<string | null>(null);
  const sub = (id: string) => pack.subtopics.find((s) => s.id === id)!;
  const head = `track-${track.id}`;

  return (
    <section className="card" aria-labelledby={head}>
      <div className="row">
        <h2 id={head} className="grow">{pack.name}</h2>
        <span className="muted small mono">{pack.examCode} · blueprint v{pack.blueprintVersion}</span>
      </div>
      <div className="grid two">
        <div>
          <div className="label">Exam</div>
          {pace.daysLeft !== undefined && pace.status !== "passed" ? (
            <div className="big">{pace.daysLeft} <small>days left</small></div>
          ) : (
            <div className="big small-big">{PACE_TEXT[pace.status]}</div>
          )}
          {track.examDate ? (
            <div className={`pill ${pace.status}`}>{PACE_TEXT[pace.status]}</div>
          ) : (
            <button className="link" aria-label={`Set exam date for ${pack.name}`} onClick={() => view("settings")}>Set exam date</button>
          )}
          <div className="muted small">
            Confidence {Math.round(pace.readiness * 100)}% of target
            {pace.neededPerDay !== undefined && pace.gap > 0
              ? ` · need +${pace.neededPerDay.toFixed(1)} pts/day · last 7d +${pace.gainedPerDayLast7.toFixed(1)}/day`
              : ` (${track.targetConfidence}/5 on every topic)`}
          </div>
        </div>
        <ReadinessSummary r={ready} track={track} pack={pack} />
      </div>
      {suggest && <ExamSuggestionBanner s={suggest} r={ready} track={track} />}
      <HoldingBack r={ready} pack={pack} onQuiz={setQuiz} />
      <h3>Study next</h3>
      <ol className="next">
        {ranked.slice(0, 3).map((r) => (
          <li key={r.subtopicId}>
            <div className="grow">
              <div><b>{r.subtopicId}</b> {sub(r.subtopicId).text}</div>
              <div className="muted small">{r.reason}</div>
            </div>
            <button className="btn" aria-label={`Log ${pack.examCode} ${r.subtopicId}`} onClick={() => openLog({ trackId: track.id, subtopicIds: [r.subtopicId] })}>Log</button>
          </li>
        ))}
      </ol>
      <button className="link" aria-label={`See full blueprint for ${pack.name}`} onClick={() => view("blueprint")}>See full blueprint</button>
      {quiz && <QuizPanel key={quiz} pack={pack} track={track} start={{ kind: "topic", subtopicId: quiz }} onClose={() => setQuiz(null)} />}
    </section>
  );
}

export function CourseCard({ track, pack, view, startStudy }: {
  track: CertTrack; pack: CoursePack; view: (s: Screen) => void; startStudy: (trackId: string, subtopicId: string) => void;
}) {
  const { data, today, dispatch, openLog } = useApp();
  const run = useCelebrate();
  const progress = courseProgress(pack, track);
  const next = nextChapter(pack, track);
  const last = lastTicked(pack, track);
  // The path's next course is offered once this one is finished, until it is being studied.
  const offer = courseFinished(pack, track) ? nextInPath(data, pack.id) : undefined;
  const offerActive = !!offer && data.tracks.some((t) => t.packId === offer.id && data.profile.activeTrackIds.includes(t.id));
  const cardRef = useRef<HTMLElement>(null);
  const head = `track-${track.id}`;
  const tick = (chapterId: string, done: boolean) => {
    run({ t: "tickChapter", trackId: track.id, chapterId, done, on: today });
    // The last tick (or the only Undo) removes the button that was pressed: keep focus on the card.
    if (done ? progress.done + 1 === progress.total : progress.done === 1) cardRef.current?.focus();
  };

  return (
    <section className="card" aria-labelledby={head} ref={cardRef} tabIndex={-1}>
      <div className="row">
        <h2 id={head} className="grow">{pack.name}</h2>
        <span className="pill">{pack.platform}</span>
        {!isBundledPack(pack.id) && pack.platform !== "Custom" && <span className="pill">Custom</span>}
      </div>
      <div className="bar" role="progressbar" aria-label={`Progress in ${pack.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.pct}>
        <span style={{ width: `${progress.pct}%` }} />
      </div>
      <div className="muted small mono">{progress.done} of {progress.total} chapters done · {progress.pct}%</div>

      {next ? (
        <div className="row chapter-row">
          <div className="grow">
            <span className="label">Next chapter</span>
            {next.text}
          </div>
          <button className="btn primary" aria-label={`Mark chapter done: ${next.text}`} onClick={() => tick(next.id, true)}>Mark chapter done</button>
          <button className="btn" aria-label={`Start focus on ${next.text}`} onClick={() => startStudy(track.id, next.id)}>Start focus</button>
          <button className="btn" aria-label={`Log ${next.text}`} onClick={() => openLog({ trackId: track.id, subtopicIds: [next.id] })}>Log</button>
        </div>
      ) : (
        <div className="banner" role="status">
          Course finished. It's a trophy on your profile (+{COURSE_TROPHY_XP} XP).
          {offer && !offerActive && (
            <>
              {" "}Next on this path:{" "}
              <button className="btn small" onClick={() => dispatch({ t: "startCourse", packId: offer.id, on: today })}>Start {offer.name}</button>
            </>
          )}
        </div>
      )}
      {last && (
        <div className="row chapter-row">
          <span className="muted small grow">Last done: {last.text}</span>
          <button className="btn small" aria-label={`Undo done: ${last.text}`} onClick={() => tick(last.id, false)}>Undo</button>
        </div>
      )}
      <button className="link" aria-label={`See all chapters of ${pack.name}`} onClick={() => view("blueprint")}>See all chapters</button>
    </section>
  );
}
