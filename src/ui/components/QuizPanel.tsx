import { useRef, useState } from "react";
import { buildCoachContext, coachSystemFor, parseQuiz, quizPrompt, type QuizQuestion } from "../../core/aiContext";
import { currentConfidence } from "../../core/confidence";
import { nextChapter } from "../../core/courses";
import { rankSubtopics } from "../../core/nextSteps";
import { newId } from "../../core/data";
import { suggestConfidence } from "../../core/sources";
import { isCoursePack, type Confidence } from "../../core/types";
import { aiChoice, CoachError, complete } from "../../platform/ai";
import { useGoal } from "../state";
import { useCelebrate } from "../useCelebrate";
import { TopicOptions, topicName } from "./TopicOptions";

export function QuizPanel({ onClose }: { onClose: () => void }) {
  const { data, pack, today, track } = useGoal();
  const run = useCelebrate();
  const course = isCoursePack(pack);
  const [subId, setSubId] = useState(
    () => (isCoursePack(pack) ? nextChapter(pack, track)?.id : rankSubtopics(data, pack, track, today)[0]?.subtopicId) ?? pack.subtopics[0].id,
  );
  const [qs, setQs] = useState<QuizQuestion[] | null>(null);
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<{ pct: number; suggested: number } | null>(null);
  const started = useRef(0);
  const sub = pack.subtopics.find((s) => s.id === subId)!;

  async function start() {
    setBusy(true);
    setErr(null);
    setResult(null);
    setPicked({});
    try {
      const text = await complete(coachSystemFor(pack), quizPrompt(buildCoachContext(data, pack, track, today), pack, sub.id), { ...aiChoice(data.settings), timeoutMs: 60_000 });
      const parsed = parseQuiz(text);
      if ("error" in parsed) throw new CoachError(parsed.error);
      setQs(parsed.questions);
      started.current = Date.now();
    } catch (e) {
      setErr(`Couldn't build the quiz: ${e instanceof CoachError ? e.message : "unexpected error"}. Try again.`);
    } finally {
      setBusy(false);
    }
  }

  function finish() {
    if (!qs) return;
    const correct = qs.filter((q, i) => picked[i] === q.answer).length;
    const pct = Math.round((correct / qs.length) * 100);
    const minutes = Math.max(1, Math.round((Date.now() - started.current) / 60_000));
    run({ t: "addEntry", e: { id: newId(), at: new Date().toISOString(), trackId: track.id, type: "quiz", minutes, subtopicIds: [sub.id], score: pct } });
    setResult({ pct, suggested: suggestConfidence(pct) });
  }

  const current = currentConfidence(data, track.id, sub.id);
  return (
    <div className="quiz">
      <div className="row">
        <label className="grow">
          <span className="label">{course ? "Chapter" : "Topic"}</span>
          <select value={subId} onChange={(e) => { setSubId(e.target.value); setQs(null); setResult(null); }}>
            <TopicOptions pack={pack} />
          </select>
        </label>
        <button className="btn primary" disabled={busy} onClick={start}>{busy ? "Writing questions…" : qs ? "New quiz" : "Start quiz"}</button>
        <button className="btn" onClick={onClose}>Close quiz</button>
      </div>
      {err && <div className="banner error" role="alert">{err}</div>}
      {qs && (
        <ol className="questions">
          {qs.map((q, i) => (
            <li key={i}>
              <p>{q.q}</p>
              {q.choices.map((c, j) => {
                const show = result !== null;
                const cls = show ? (j === q.answer ? "right" : picked[i] === j ? "wrong" : "") : "";
                return (
                  <label key={j} className={`choice ${cls}`}>
                    <input type="radio" name={`q${i}`} disabled={show} checked={picked[i] === j} onChange={() => setPicked({ ...picked, [i]: j })} />
                    {c}
                  </label>
                );
              })}
              {result && <p className="muted small">{q.why}</p>}
            </li>
          ))}
        </ol>
      )}
      {qs && !result && (
        <button className="btn primary" disabled={Object.keys(picked).length < qs.length} onClick={finish}>Check answers</button>
      )}
      {result && (
        <div className="banner">
          Scored {result.pct}% · logged as a quiz session.
          {/* Courses have no confidence ratings. */}
          {!course && result.suggested !== current && (
            <>
              {" "}Your confidence on {topicName(pack, sub.id)} is {current}/5; this result suggests {result.suggested}/5.{" "}
              <button className="link" onClick={() => {
                run({ t: "setConfidence", ev: { at: new Date().toISOString(), trackId: track.id, subtopicId: sub.id, value: result.suggested as Confidence } });
                setResult({ ...result, suggested: result.suggested });
              }}>Set to {result.suggested}</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
