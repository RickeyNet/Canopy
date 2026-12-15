/**
 * The practice-test screen: an exam-style runner over core/testSession.ts. The AI only writes the questions
 * (prompt from core/aiContext.ts) and, on request, explains one more; the app checks, runs and scores them.
 * Opened from Today's coach card (a mixed test), a Blueprint topic (one topic) and History (a past test's review).
 * It covers the Focus screen, so it carries the focus timer (FocusMini) under its title.
 * A test in progress is saved after every answer, flag and move (`openTests`), so leaving it or closing the app keeps it
 * for resuming from the setup screen.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { coachSystemFor, DEFAULT_TEST_SIZE, explainMorePrompt, practiceTestPrompt, quizPlan, TEST_SIZES, type PlanItem } from "../../core/aiContext";
import { currentConfidence } from "../../core/confidence";
import { newId } from "../../core/data";
import { suggestConfidence } from "../../core/sources";
import {
  answer, answeredCount, back, createSession, flaggedOnes, isRight, jump, LETTERS, next, parseTestReply, quizEntries, resume, score,
  submit, toggleFlag, touch, unanswered, wrongOnes,
} from "../../core/testSession";
import { isCoursePack, type CertTrack, type Confidence, type Pack, type TestSession } from "../../core/types";
import { aiChoice, CoachError, complete } from "../../platform/ai";
import { useApp } from "../state";
import { useCelebrate } from "../useCelebrate";
import { ConfirmDialog } from "./ConfirmDialog";
import { FocusMini } from "./FocusMini";
import { Select } from "./Select";
import { topicOptions } from "./TopicOptions";

export type TestStart =
  /** A mixed test across the weakest topics. */
  | { kind: "mixed" }
  /** One topic (a Blueprint row). */
  | { kind: "topic"; subtopicId: string }
  /** A submitted test from History: straight to its results and review. */
  | { kind: "review"; session: TestSession };

type Phase = "setup" | "loading" | "test" | "results" | "review";

/** Writing 20 questions with explanations takes a while. */
const WRITE_TIMEOUT_MS = 240_000;

const topicLabel = (pack: Pack, id: string) => {
  const s = pack.subtopics.find((x) => x.id === id);
  if (!s) return isCoursePack(pack) ? "removed chapter" : id;
  return isCoursePack(pack) ? s.text : `${s.id} ${s.text}`;
};

export function QuizPanel({ pack, track, start, onClose }: { pack: Pack; track: CertTrack; start: TestStart; onClose: () => void }) {
  const { data, today, dispatch } = useApp();
  const run = useCelebrate();
  const [phase, setPhase] = useState<Phase>(start.kind === "review" ? "results" : "setup");
  const [size, setSize] = useState<number>(start.kind === "topic" ? 5 : DEFAULT_TEST_SIZE);
  const [topicId, setTopicId] = useState(start.kind === "topic" ? start.subtopicId : pack.subtopics[0].id);
  const [session, setSession] = useState<TestSession | null>(start.kind === "review" ? start.session : null);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"submit" | "leave" | null>(null);
  const [wrongOnly, setWrongOnly] = useState(false);
  const [extra, setExtra] = useState<Record<string, { busy?: boolean; text?: string; err?: string }>>({});
  const [setConf, setSetConf] = useState<Record<string, number>>({});
  const fresh = start.kind !== "review";
  // This track's unfinished tests, newest first, except the one being taken.
  const open = (data.openTests ?? []).filter((s) => s.trackId === track.id && s.id !== session?.id).reverse();

  // Keep the test in progress, as it stands, after every change: leaving or closing the app doesn't lose it.
  useEffect(() => {
    if (phase === "test" && session && !session.submittedAt) dispatch({ t: "saveOpenTest", session: touch(session, new Date().toISOString()) });
  }, [phase, session, dispatch]);

  function resumeTest(saved: TestSession) {
    setNote(null);
    setErr(null);
    setSession(resume(saved, new Date().toISOString()));
    setPhase("test");
  }
  const ref = useRef<HTMLDivElement>(null);
  const returnFocus = useRef(document.activeElement);

  useEffect(() => {
    const prev = returnFocus.current;
    return () => (prev as HTMLElement | null)?.focus?.();
  }, []);
  // Each phase and question starts with the keyboard in the dialog.
  useEffect(() => {
    if (confirm) return;
    const el = ref.current?.querySelector<HTMLElement>("[data-autofocus]") ?? ref.current?.querySelector<HTMLElement>("button:not(:disabled)");
    el?.focus();
  }, [phase, session?.index, confirm]);

  const plan: PlanItem[] = start.kind === "mixed" ? quizPlan(data, pack, track, today, size) : [{ subtopicId: topicId, n: size }];

  async function write() {
    setPhase("loading");
    setErr(null);
    setNote(null);
    try {
      const text = await complete(coachSystemFor(pack), practiceTestPrompt(data, pack, track, today, plan),
        { ...aiChoice(data.settings), timeoutMs: WRITE_TIMEOUT_MS });
      const parsed = parseTestReply(text, pack, { newId, allowed: plan.map((p) => p.subtopicId) });
      if ("error" in parsed) throw new CoachError(parsed.error);
      if (parsed.dropped) setNote(`${parsed.dropped} incomplete question${parsed.dropped === 1 ? " was" : "s were"} left out.`);
      setSession(createSession({ id: newId(), trackId: track.id, packId: pack.id, questions: parsed.questions, startedAt: new Date().toISOString() }));
      setPhase("test");
    } catch (e) {
      setErr(`Couldn't write the test: ${e instanceof CoachError ? e.message : "unexpected error"}.`);
      setPhase("setup");
    }
  }

  function finish() {
    if (!session) return;
    const done = submit(session, new Date().toISOString());
    run({ t: "finishTest", session: done, entries: quizEntries(done, pack, newId) });
    setSession(done);
    setConfirm(null);
    setPhase("results");
  }

  async function explainMore(i: number) {
    if (!session) return;
    const q = session.questions[i];
    setExtra((x) => ({ ...x, [q.id]: { busy: true } }));
    try {
      const text = await complete(coachSystemFor(pack), explainMorePrompt(pack, q, session.chosen[i]), { ...aiChoice(data.settings), timeoutMs: 90_000 });
      setExtra((x) => ({ ...x, [q.id]: { text } }));
    } catch (e) {
      setExtra((x) => ({ ...x, [q.id]: { err: `Couldn't explain more: ${e instanceof CoachError ? e.message : "unexpected error"}.` } }));
    }
  }

  function close() {
    if (phase === "test") setConfirm("leave");
    else if (phase !== "loading") onClose();
  }

  // The questions the review steps through: all, or the wrong ones only.
  const reviewList = session ? (wrongOnly ? wrongOnes(session) : session.questions.map((_, i) => i)) : [];
  const reviewPos = session ? Math.max(0, reviewList.indexOf(session.index)) : 0;

  function onKey(e: KeyboardEvent) {
    if (confirm) return;
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    if (e.key === "Tab" && ref.current) {
      const f = ref.current.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), textarea");
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      return;
    }
    if (!session || (phase !== "test" && phase !== "review")) return;
    const t = e.target as HTMLElement;
    if (t.closest("input, textarea, [role=combobox], [role=listbox]") || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    const move = (to: number) => setSession(jump(session, to));
    if (phase === "test") {
      const pick = LETTERS.findIndex((l) => l.toLowerCase() === k);
      if (pick >= 0) { e.preventDefault(); setSession(answer(session, pick)); return; }
      if (k === "f") { e.preventDefault(); setSession(toggleFlag(session)); return; }
      if (e.key === "ArrowRight") { e.preventDefault(); setSession(next(session)); return; }
      if (e.key === "ArrowLeft") { e.preventDefault(); setSession(back(session)); return; }
      // Enter moves on, except on a button that isn't an answer (Back, Flag, the map, Submit do their own thing).
      if (e.key === "Enter" && (!t.closest("button") || t.closest(".answer"))) {
        e.preventDefault();
        if (session.index < session.questions.length - 1) setSession(next(session));
        else setConfirm("submit");
      }
      return;
    }
    if (!reviewList.length) return;
    if (e.key === "ArrowRight" || (e.key === "Enter" && !t.closest("button"))) { e.preventDefault(); move(reviewList[Math.min(reviewList.length - 1, reviewPos + 1)]); }
    if (e.key === "ArrowLeft") { e.preventDefault(); move(reviewList[Math.max(0, reviewPos - 1)]); }
  }

  const one = session && new Set(session.questions.map((q) => q.subtopicId)).size === 1 ? session.questions[0].subtopicId : undefined;
  const title = start.kind === "topic" || one ? `Practice test: ${topicLabel(pack, one ?? topicId)}` : `Practice test: ${pack.name}`;
  return (
    <div className="overlay test-overlay">
      <div className="dialog test-dialog" role="dialog" aria-modal="true" aria-labelledby="test-title" ref={ref} onKeyDown={onKey}>
        <div className="row test-top">
          <h2 id="test-title" className="grow">{title}</h2>
          {/* Slot for the exam timer (TestSession.timeLimitMin); practice tests have none yet. */}
          <span className="test-timer mono" aria-live="off" />
          <button className="btn" disabled={phase === "loading"} onClick={close}>{phase === "test" ? "Leave test" : "Close test"}</button>
        </div>
        {/* The dialog covers the Focus screen, so its timer is here too. */}
        <FocusMini />

        {(phase === "setup" || phase === "loading") && (
          <Setup pack={pack} start={start} plan={plan} size={size} setSize={setSize} topicId={topicId} setTopicId={setTopicId}
            busy={phase === "loading"} err={err} onStart={write} />
        )}
        {phase === "setup" && open.length > 0 && <Unfinished pack={pack} tests={open} onResume={resumeTest} />}

        {phase === "test" && session && <Runner pack={pack} s={session} set={setSession} note={note} onSubmit={() => setConfirm("submit")} />}

        {phase === "results" && session && (
          <Results pack={pack} track={track} s={session} fresh={fresh} setConfs={setConf}
            onSetConf={(id, v) => {
              run({ t: "setConfidence", ev: { at: new Date().toISOString(), trackId: track.id, subtopicId: id, value: v as Confidence } });
              setSetConf((c) => ({ ...c, [id]: v }));
            }}
            onReview={(wrong) => {
              setWrongOnly(wrong);
              const list = wrong ? wrongOnes(session) : [0];
              setSession(jump(session, list[0] ?? 0));
              setPhase("review");
            }}
            onAgain={fresh ? () => { setSession(null); setExtra({}); setSetConf({}); setPhase("setup"); } : undefined} />
        )}

        {phase === "review" && session && (
          <Review pack={pack} s={session} list={reviewList} pos={reviewPos} wrongOnly={wrongOnly} extra={extra}
            onWrongOnly={(w) => {
              setWrongOnly(w);
              const list = w ? wrongOnes(session) : session.questions.map((_, i) => i);
              if (list.length && !list.includes(session.index)) setSession(jump(session, list[0]));
            }}
            go={(i) => setSession(jump(session, i))} onExplain={explainMore} onResults={() => setPhase("results")} />
        )}

        {confirm === "submit" && session && (
          <SubmitConfirm s={session} onCancel={() => setConfirm(null)} onSubmit={finish}
            onGo={(i) => { setConfirm(null); setSession(jump(session, i)); }} />
        )}
        {confirm === "leave" && (
          <ConfirmDialog title="Leave this test?" alert onCancel={() => setConfirm(null)}>
            <p>Your answers so far are saved: resume it later from Quiz me or a topic's quiz. Nothing is logged until you submit.</p>
            <div className="actions">
              <button className="btn" onClick={() => setConfirm(null)}>Keep going</button>
              <button className="btn primary" onClick={onClose}>Save and leave</button>
              <button className="btn danger" onClick={() => { if (session) dispatch({ t: "discardOpenTest", id: session.id }); onClose(); }}>Discard test</button>
            </div>
          </ConfirmDialog>
        )}
      </div>
    </div>
  );
}

/** Unfinished tests of this track, each with how far it got and a Resume button. */
function Unfinished({ pack, tests, onResume }: { pack: Pack; tests: TestSession[]; onResume: (s: TestSession) => void }) {
  return (
    <div className="test-setup">
      <span className="label">Unfinished tests</span>
      <ul className="test-plan">
        {tests.map((s) => {
          const topics = [...new Set(s.questions.map((q) => q.subtopicId))];
          const what = topics.length === 1 ? topicLabel(pack, topics[0]) : `${topics.length} ${isCoursePack(pack) ? "chapters" : "topics"}`;
          return (
            <li key={s.id}>
              <span className="grow">{what} · {answeredCount(s)} of {s.questions.length} answered · started {new Date(s.startedAt).toLocaleDateString()}</span>
              <button className="btn small" onClick={() => onResume(s)}>Resume</button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Setup({ pack, start, plan, size, setSize, topicId, setTopicId, busy, err, onStart }: {
  pack: Pack; start: TestStart; plan: PlanItem[]; size: number; setSize: (n: number) => void; topicId: string; setTopicId: (id: string) => void;
  busy: boolean; err: string | null; onStart: () => void;
}) {
  const course = isCoursePack(pack);
  return (
    <div className="test-setup">
      <p className="muted">
        {start.kind === "mixed"
          ? `A mixed test across your weakest ${course ? "chapters" : "topics"}, weighted by ${course ? "where you are" : "how weak each one is and its domain's weight"}.`
          : `Questions on one ${course ? "chapter" : "topic"}.`}
        {" "}Answer them like an exam, then review each one with why the right answer is right and why the others are wrong.
      </p>
      <div className="form-row">
        {start.kind === "topic" && (
          <Select label={course ? "Chapter" : "Topic"} className="grow" value={topicId} options={topicOptions(pack)} onChange={setTopicId} disabled={busy} />
        )}
        <Select label="Questions" fit value={String(size)} disabled={busy} onChange={(v) => setSize(Number(v))}
          options={TEST_SIZES.map((n) => ({ value: String(n), label: `${n} questions` }))} />
      </div>
      {start.kind === "mixed" && (
        <div>
          <span className="label">{course ? "Chapters" : "Topics"} in this test</span>
          <ul className="test-plan">
            {plan.map((p) => (
              <li key={p.subtopicId}><span className="grow">{topicLabel(pack, p.subtopicId)}</span><span className="num muted">{p.n}</span></li>
            ))}
          </ul>
        </div>
      )}
      {err && <div className="banner error" role="alert">{err} Check Settings &gt; AI coach, then try again.</div>}
      <div className="actions">
        <button className="btn primary" data-autofocus disabled={busy} onClick={onStart}>
          {busy ? `Writing ${size} questions…` : err ? "Try again" : "Start test"}
        </button>
      </div>
      {busy && <p className="muted small" role="status">Writing the questions and their explanations can take a minute or two.</p>}
    </div>
  );
}

/** Question N of M with a progress bar. */
function Progress({ n, m, label }: { n: number; m: number; label?: string }) {
  return (
    <div className="test-progress">
      <div className="row">
        <span className="mono grow">Question <span className="num">{n}</span> of <span className="num">{m}</span></span>
        {label && <span className="muted small">{label}</span>}
      </div>
      <span className="bar" role="progressbar" aria-label="Progress through the test" aria-valuemin={1} aria-valuemax={m} aria-valuenow={n}>
        <span style={{ width: `${(n / m) * 100}%` }} />
      </span>
    </div>
  );
}

function Runner({ pack, s, set, note, onSubmit }: { pack: Pack; s: TestSession; set: (s: TestSession) => void; note: string | null; onSubmit: () => void }) {
  const q = s.questions[s.index];
  const last = s.index === s.questions.length - 1;
  const answered = s.questions.length - unanswered(s).length;
  return (
    <div className="test-body">
      <Progress n={s.index + 1} m={s.questions.length} label={`${answered} answered`} />
      {note && <p className="muted small">{note}</p>}
      <p className="muted small mono">{topicLabel(pack, q.subtopicId)}</p>
      <p className="test-q" id="test-q">{q.q}</p>
      <div className="answers" role="radiogroup" aria-labelledby="test-q">
        {q.choices.map((c, i) => (
          <button key={i} role="radio" aria-checked={s.chosen[s.index] === i} data-autofocus={s.chosen[s.index] === i || (s.chosen[s.index] === null && i === 0) ? true : undefined}
            className={`answer${s.chosen[s.index] === i ? " on" : ""}`} onClick={() => set(answer(s, i))}>
            <span className="letter mono" aria-hidden>{LETTERS[i]}</span>
            <span className="grow">{c}</span>
          </button>
        ))}
      </div>
      <div className="row test-nav">
        <button className="btn" disabled={s.index === 0} onClick={() => set(back(s))}>Back</button>
        <button className="btn" aria-pressed={s.flagged[s.index]} onClick={() => set(toggleFlag(s))}>
          {s.flagged[s.index] ? "Unflag" : "Flag for review"}
        </button>
        <span className="grow" />
        {!last && <button className="btn" onClick={() => set(next(s))}>Next</button>}
        <button className={`btn${last ? " primary" : ""}`} onClick={onSubmit}>Submit test</button>
      </div>
      <QuestionMap s={s} list={s.questions.map((_, i) => i)} go={(i) => set(jump(s, i))} />
      <p className="muted small">Keys: A-D to answer, F to flag, ← → or Enter to move.</p>
    </div>
  );
}

/** Numbered buttons to jump to any question; shows answered, flagged and (after submit) right or wrong. */
function QuestionMap({ s, list, go }: { s: TestSession; list: number[]; go: (i: number) => void }) {
  const done = !!s.submittedAt;
  return (
    <nav className="qmap" aria-label="Question map">
      {list.map((i) => {
        const state = done ? (isRight(s, i) ? "right" : "wrong") : s.chosen[i] !== null ? "answered" : "open";
        const words = [done ? (isRight(s, i) ? "right" : s.chosen[i] === null ? "unanswered" : "wrong") : s.chosen[i] !== null ? "answered" : "unanswered"];
        if (s.flagged[i]) words.push("flagged");
        return (
          <button key={i} className={`qcell ${state}${i === s.index ? " current" : ""}`} aria-current={i === s.index ? "step" : undefined}
            aria-label={`Question ${i + 1}, ${words.join(", ")}`} onClick={() => go(i)}>
            <span className="num">{i + 1}</span>
            {s.flagged[i] && <span className="flag" aria-hidden>F</span>}
          </button>
        );
      })}
    </nav>
  );
}

function SubmitConfirm({ s, onCancel, onSubmit, onGo }: { s: TestSession; onCancel: () => void; onSubmit: () => void; onGo: (i: number) => void }) {
  const open = unanswered(s);
  const flags = flaggedOnes(s);
  const list = (xs: number[]) => xs.map((i) => (
    <button key={i} className="link num" onClick={() => onGo(i)} aria-label={`Go to question ${i + 1}`}>{i + 1}</button>
  ));
  return (
    <ConfirmDialog title="Submit this test?" onCancel={onCancel}>
      {!open.length && !flags.length && <p>Every question is answered and none is flagged.</p>}
      {open.length > 0 && (
        <p className="warn-text">
          {open.length} unanswered ({open.length === 1 ? "it counts" : "they count"} as wrong):{" "}<span className="qlist">{list(open)}</span>
        </p>
      )}
      {flags.length > 0 && <p>{flags.length} flagged for review:{" "}<span className="qlist">{list(flags)}</span></p>}
      <div className="actions">
        <button className="btn" onClick={onCancel}>Keep answering</button>
        <button className="btn primary" onClick={onSubmit}>Submit test</button>
      </div>
    </ConfirmDialog>
  );
}

function Results({ pack, track, s, fresh, setConfs, onSetConf, onReview, onAgain }: {
  pack: Pack; track: CertTrack; s: TestSession; fresh: boolean; setConfs: Record<string, number>; onSetConf: (id: string, v: number) => void;
  onReview: (wrongOnly: boolean) => void; onAgain?: () => void;
}) {
  const { data } = useApp();
  const r = score(s, pack);
  const course = isCoursePack(pack);
  const wrong = wrongOnes(s).length;
  return (
    <div className="test-body">
      <p className="test-score">
        <span className="num">{r.pct}%</span> <span className="muted">{r.correct} of {r.total} right</span>
      </p>
      {fresh && <p className="muted small">Logged as a quiz session on each {course ? "chapter" : "topic"} below.</p>}
      {!fresh && s.submittedAt && <p className="muted small">Taken {new Date(s.submittedAt).toLocaleString()}.</p>}
      <table className="test-results">
        <caption className="label">By {course ? "chapter" : "topic"}</caption>
        <thead><tr><th scope="col">{course ? "Chapter" : "Topic"}</th><th scope="col">Right</th><th scope="col">Score</th></tr></thead>
        <tbody>
          {r.bySubtopic.map((t) => (
            <tr key={t.id}><td>{topicLabel(pack, t.id)}</td><td className="num">{t.correct}/{t.total}</td><td className="num">{t.pct}%</td></tr>
          ))}
        </tbody>
      </table>
      {!course && r.byDomain.length > 1 && (
        <table className="test-results">
          <caption className="label">By domain</caption>
          <thead><tr><th scope="col">Domain</th><th scope="col">Right</th><th scope="col">Score</th></tr></thead>
          <tbody>
            {r.byDomain.map((t) => (
              <tr key={t.id}><td>{t.id}.0 {pack.domains.find((d) => d.id === t.id)?.name}</td><td className="num">{t.correct}/{t.total}</td><td className="num">{t.pct}%</td></tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="actions start">
        <button className="btn primary" data-autofocus onClick={() => onReview(false)}>Review answers</button>
        <button className="btn" disabled={!wrong} onClick={() => onReview(true)}>Review wrong only ({wrong})</button>
        {onAgain && <button className="btn" onClick={onAgain}>Start another test</button>}
      </div>
      {/* Courses have no confidence ratings. */}
      {fresh && !course && (
        <div className="test-conf">
          <span className="label">Suggested confidence</span>
          {r.bySubtopic.map((t) => {
            const now = setConfs[t.id] ?? currentConfidence(data, track.id, t.id);
            const sug = suggestConfidence(t.pct);
            return (
              <p key={t.id} className="small">
                <span className="mono">{t.id}</span>: your confidence is {now}/5; {t.pct}% suggests {sug}/5.{" "}
                {sug !== now
                  ? <button className="link" onClick={() => onSetConf(t.id, sug)}>Set {t.id} to {sug}</button>
                  : <span className="muted">Matches.</span>}
              </p>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Review({ pack, s, list, pos, wrongOnly, extra, onWrongOnly, go, onExplain, onResults }: {
  pack: Pack; s: TestSession; list: number[]; pos: number; wrongOnly: boolean; extra: Record<string, { busy?: boolean; text?: string; err?: string }>;
  onWrongOnly: (w: boolean) => void; go: (i: number) => void; onExplain: (i: number) => void; onResults: () => void;
}) {
  const filter = (
    <div className="row">
      <label className="check-label grow">
        <input type="checkbox" checked={wrongOnly} onChange={(e) => onWrongOnly(e.target.checked)} />
        Show wrong answers only
      </label>
      <button className="btn" onClick={onResults}>Back to results</button>
    </div>
  );
  if (!list.length) {
    return <div className="test-body">{filter}<p>No wrong answers to review. Every question was right.</p></div>;
  }
  const i = list[pos] ?? list[0];
  const q = s.questions[i];
  const mine = s.chosen[i];
  const right = mine === q.answer;
  // Your own wrong pick first, then the other wrong choices in letter order.
  const wrongs = q.choices.map((_, j) => j).filter((j) => j !== q.answer).sort((a, b) => Number(b === mine) - Number(a === mine));
  const more = extra[q.id];
  return (
    <div className="test-body">
      {filter}
      <Progress n={i + 1} m={s.questions.length} label={wrongOnly ? `wrong ${pos + 1} of ${list.length}` : undefined} />
      <p className="muted small mono">
        {topicLabel(pack, q.subtopicId)}
        {q.reference?.subPoint && <> · {q.reference.subPoint}</>}
      </p>
      <p className="test-q">
        {q.q} <span className={`pill ${right ? "ahead" : "behind"}`}>{right ? "right" : mine === null ? "unanswered" : "wrong"}</span>
      </p>
      <ul className="answers review" aria-label="Choices">
        {q.choices.map((c, j) => (
          <li key={j} className={`answer${j === q.answer ? " right" : j === mine ? " wrong" : ""}`}>
            <span className="letter mono" aria-hidden>{LETTERS[j]}</span>
            <span className="grow"><span className="sr-only">{LETTERS[j]}: </span>{c}</span>
            {j === q.answer && <span className="pill ahead">right answer</span>}
            {j === mine && <span className={`pill ${j === q.answer ? "ahead" : "behind"}`}>your answer</span>}
          </li>
        ))}
      </ul>
      <section className="why">
        <h3>Why {LETTERS[q.answer]} is right</h3>
        <p>{q.explanation}</p>
      </section>
      {mine === null && <p className="muted">You left this one unanswered.</p>}
      {wrongs.map((j) => (
        <section key={j} className={`why${j === mine ? " mine" : ""}`}>
          <h3>{j === mine ? `Why your answer (${LETTERS[j]}) is wrong` : `Why ${LETTERS[j]} is wrong`}</h3>
          <p>{q.whyWrong[j]}</p>
        </section>
      ))}
      <div className="row">
        <button className="btn" disabled={more?.busy} onClick={() => onExplain(i)}>{more?.busy ? "Explaining…" : more?.text ? "Explain again" : "Explain more"}</button>
      </div>
      {more?.err && <div className="banner error" role="alert">{more.err}</div>}
      {more?.text && <pre className="prose coach-out" aria-live="polite">{more.text}</pre>}
      <div className="row test-nav">
        <button className="btn" disabled={pos === 0} onClick={() => go(list[pos - 1])}>Back</button>
        <span className="grow" />
        <button className="btn" data-autofocus disabled={pos >= list.length - 1} onClick={() => go(list[pos + 1])}>Next</button>
      </div>
      <QuestionMap s={s} list={list} go={go} />
    </div>
  );
}
