import { useState } from "react";
import { currentConfidence, lastStudied } from "../../core/confidence";
import { daysBetween } from "../../core/dates";
import { latestDomainScores } from "../../core/sources";
import { chapterLessonProgress, chapterLessons, courseProgress, currentLesson, lessonDone, lessonStep, nextChapter } from "../../core/courses";
import { rankSubtopics } from "../../core/nextSteps";
import { isBundledPack } from "../../core/packs";
import { examSuggestion, readiness } from "../../core/readiness";
import { isCoursePack, type CertPack, type CertTrack, type Confidence, type CoursePack } from "../../core/types";
import { useApp, useGoal } from "../state";
import { useCelebrate } from "../useCelebrate";
import { LessonList } from "../components/LessonList";
import { QuizPanel } from "../components/QuizPanel";
import { ExamSuggestionBanner, HoldingBack, ReadinessSummary } from "../components/Readiness";
import { Tip } from "../components/Tip";

/** The viewed track's outline: a cert's blueprint with ratings, or a course's chapter checklist. */
export function Blueprint() {
  const { pack, track } = useGoal();
  // A practice test on one topic or chapter (its Quiz button).
  const [quiz, setQuiz] = useState<string | null>(null);
  return (
    <>
      {isCoursePack(pack) ? <Chapters pack={pack} track={track} onQuiz={setQuiz} /> : <CertBlueprint pack={pack} track={track} onQuiz={setQuiz} />}
      {quiz && <QuizPanel key={quiz} pack={pack} track={track} start={{ kind: "topic", subtopicId: quiz }} onClose={() => setQuiz(null)} />}
    </>
  );
}

function Chapters({ pack, track, onQuiz }: { pack: CoursePack; track: CertTrack; onQuiz: (id: string) => void }) {
  const { today, openLog } = useApp();
  const run = useCelebrate();
  const ticked = track.chaptersDone ?? {};
  const next = nextChapter(pack, track);
  const { done, total, pct } = courseProgress(pack, track);
  const now = currentLesson(pack, track);
  const step = now ? lessonStep(track, now.lesson.id) : 0;
  // The chapter of the lesson in progress starts open.
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const isOpen = (id: string) => open[id] ?? id === now?.chapter.id;
  return (
    <div className="page">
      <header className="page-head">
        <h1>Blueprint</h1>
        <Tip id="blueprint" />
        <p className="muted">{pack.name} on {pack.platform}: {done} of {total} chapters done ({pct}%).</p>
        {pack.note && <p className="muted small">{pack.note}</p>}
        {now && (
          <p className="muted">
            Lesson in progress: {now.lesson.title}
            {step > 0 && <>, step <span className="num">{step}</span> of <span className="num">{now.lesson.steps}</span></>}
          </p>
        )}
      </header>
      {pack.domains.map((d) => (
        <section key={d.id} className="card domain" aria-labelledby={`part-${d.id}`}>
          <h2 id={`part-${d.id}`} className="part-head">{d.name}</h2>
          <ul className="subs">
            {pack.subtopics.filter((s) => s.domainId === d.id).map((s) => {
              const lessons = chapterLessons(s);
              const lp = chapterLessonProgress(s, track);
              return (
              <li key={s.id} className={lessons.length ? "has-lessons" : undefined}>
                <label className="check-label grow">
                  <input type="checkbox" checked={ticked[s.id] !== undefined}
                    onChange={(e) => run({ t: "tickChapter", trackId: track.id, chapterId: s.id, done: e.target.checked, on: today })} />
                  {/* A custom course's ids stay with their chapters through edits, so number by position. */}
                  <span className="mono muted">{isBundledPack(pack.id) ? s.id : pack.subtopics.indexOf(s) + 1}</span>
                  <span>{s.text}</span>
                  {s.id === next?.id && <span className="pill">Next</span>}
                </label>
                <span className="muted small mono">{ticked[s.id] ? `done ${ticked[s.id]}` : ""}</span>
                {lessons.length > 0 && (
                  <button className="btn small" aria-expanded={isOpen(s.id)} aria-label={`${isOpen(s.id) ? "Hide" : "Show"} lessons of ${s.text}`}
                    onClick={() => setOpen({ ...open, [s.id]: !isOpen(s.id) })}>
                    {isOpen(s.id) ? "Hide" : "Show"} lessons <span className="num">{lp.done}/{lp.total}</span>
                  </button>
                )}
                <button className="btn small" aria-label={`Quiz me on ${s.text}`} onClick={() => onQuiz(s.id)}>Quiz</button>
                <button className="btn small" aria-label={`Log ${s.text}`} onClick={() => openLog({ trackId: track.id, subtopicIds: [s.id] })}>Log</button>
                {lessons.length > 0 && isOpen(s.id) && (
                  <LessonList lessons={lessons} done={(id) => lessonDone(track, s.id, lessons.find((l) => l.id === id)!)}
                    onTick={(lessonId, on) => run({ t: "tickLesson", trackId: track.id, lessonId, done: on, on: today, live: true })}
                    current={now?.lesson} step={step}
                    onStep={(lessonId, n) => run({ t: "setLessonStep", trackId: track.id, lessonId, step: n })} />
                )}
              </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function CertBlueprint({ pack, track, onQuiz }: { pack: CertPack; track: CertTrack; onQuiz: (id: string) => void }) {
  const { data, today, openLog } = useApp();
  const run = useCelebrate();
  const ranked = rankSubtopics(data, pack, track, today);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const scores = latestDomainScores(data, track.id);
  const ready = readiness(data, pack, track, today);
  const suggest = examSuggestion(data, pack, track, today, ready);
  const rankIndex = new Map(ranked.map((r, i) => [r.subtopicId, i]));
  const q = Math.ceil(ranked.length / 4);
  const heat = (id: string) => {
    const i = rankIndex.get(id) ?? 0;
    return i < q ? "hot" : i < 2 * q ? "warm" : "";
  };
  const setConf = (subtopicId: string, value: Confidence) =>
    run({ t: "setConfidence", ev: { at: new Date().toISOString(), trackId: track.id, subtopicId, value } });

  return (
    <div className="page">
      <header className="page-head">
        <h1>Blueprint</h1>
        <Tip id="blueprint" />
        <p className="muted">Rate each topic from 0 to 5. Red rows are where your next hour pays off most.</p>
        {pack.note && <p className="muted small">{pack.note}</p>}
      </header>
      <section className="card" aria-label={`Exam readiness for ${pack.name}`}>
        <ReadinessSummary r={ready} track={track} pack={pack} />
        {suggest && <ExamSuggestionBanner s={suggest} r={ready} track={track} />}
        <HoldingBack r={ready} pack={pack} onQuiz={onQuiz} />
      </section>
      {pack.domains.map((d) => {
        const subs = pack.subtopics.filter((s) => s.domainId === d.id);
        const avg = subs.reduce((s, x) => s + currentConfidence(data, track.id, x.id), 0) / subs.length;
        const isOpen = open[d.id] ?? false;
        return (
          <section key={d.id} className="card domain">
            <button className="domain-head" aria-expanded={isOpen} onClick={() => setOpen({ ...open, [d.id]: !isOpen })}>
              <span className="chev" aria-hidden>{isOpen ? "▾" : "▸"}</span>
              <span className="grow"><b>{d.id}.0</b> {d.name}</span>
              <span className="muted small">{d.weight}% of exam</span>
              {scores[d.id] !== undefined && <span className="pill">practice {scores[d.id]}%</span>}
              <span className="bar domain-bar" aria-label={`Average confidence ${avg.toFixed(1)} of 5`}>
                <span style={{ width: `${(avg / 5) * 100}%` }} />
              </span>
              <span className="small mono">{avg.toFixed(1)}/5</span>
            </button>
            {isOpen && (
              <ul className="subs">
                {subs.map((s) => {
                  const c = currentConfidence(data, track.id, s.id);
                  const last = lastStudied(data, track.id, s.id);
                  return (
                    <li key={s.id} className={heat(s.id)}>
                      <span className="mono id">{s.id}</span>
                      <span className="grow">{s.text}</span>
                      <span className="muted small age">{last ? `${daysBetween(last, today)}d ago` : "never"}</span>
                      <span className="conf" role="radiogroup" aria-label={`Confidence for ${s.id}`}>
                        {([0, 1, 2, 3, 4, 5] as Confidence[]).map((v) => (
                          <button key={v} role="radio" aria-checked={c === v} className={c === v ? "on" : ""} onClick={() => setConf(s.id, v)}>{v}</button>
                        ))}
                      </span>
                      <button className="btn small" aria-label={`Quiz me on ${s.id}`} onClick={() => onQuiz(s.id)}>Quiz</button>
                      <button className="btn small" onClick={() => openLog({ trackId: track.id, subtopicIds: [s.id] })}>Log</button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
