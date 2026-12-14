import { useEffect, useState } from "react";
import { briefPrompt, buildCoachContext, coachSystemFor, debriefPrompt } from "../../core/aiContext";
import { daysBetween, localDay } from "../../core/dates";
import { isCoursePack } from "../../core/types";
import { aiChoice, aiReady, CoachError, complete } from "../../platform/ai";
import { OPENAI_COMPATIBLE } from "../../platform/openaiCompatible";
import { useGoal } from "../state";
import { QuizPanel } from "./QuizPanel";

/** In-memory per-day cache so reopening Today doesn't re-bill. */
const briefCache = new Map<string, string>();

export function CoachCard() {
  const { data, pack, track, today } = useGoal();
  const [ready, setReady] = useState<boolean | undefined>(undefined);
  const [busy, setBusy] = useState<string | null>(null);
  const cacheKey = `${today}:${track.id}`;
  const [out, setOut] = useState<{ title: string; text: string } | null>(briefCache.has(cacheKey) ? { title: "Today's plan", text: briefCache.get(cacheKey)! } : null);
  const [err, setErr] = useState<{ msg: string; retry: () => void } | null>(null);
  const [quiz, setQuiz] = useState(false);

  const provider = data.settings.aiProvider;
  const aiName = provider === "openai" || provider === "xai" ? OPENAI_COMPATIBLE[provider].name : "Claude";
  useEffect(() => {
    aiReady(provider).then(setReady);
  }, [provider]);

  const lastExam = [...data.entries].filter((e) => e.trackId === track.id && e.type === "practice-exam").sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  const recentExam = lastExam && daysBetween(localDay(lastExam.at), today) <= 3 ? lastExam : undefined;

  async function run(title: string, prompt: string, cacheBrief = false) {
    setBusy(title);
    setErr(null);
    try {
      const text = await complete(coachSystemFor(pack), prompt, aiChoice(data.settings));
      if (cacheBrief) briefCache.set(cacheKey, text);
      setOut({ title, text });
    } catch (e) {
      const reason = e instanceof CoachError ? e.message : "unexpected error";
      setErr({ msg: `Coach couldn't reach ${aiName}: ${reason}.`, retry: () => run(title, prompt, cacheBrief) });
    } finally {
      setBusy(null);
    }
  }

  if (ready === undefined) return null;
  if (!ready) {
    return (
      <section className="card coach">
        <h2>AI coach: {pack.name}</h2>
        <p className="muted">Add an API key or pick your Claude subscription in Settings &gt; AI coach to enable the coach. Everything else works without it.</p>
      </section>
    );
  }

  const ctx = () => buildCoachContext(data, pack, track, today);
  const unfinished = (data.openTests ?? []).filter((s) => s.trackId === track.id).length;
  return (
    <section className="card coach">
      <div className="row">
        <h2 className="grow">AI coach: {pack.name}</h2>
        <button className="btn" disabled={!!busy} onClick={() => run("Today's plan", briefPrompt(ctx(), pack), true)}>
          {busy === "Today's plan" ? "Thinking…" : "Plan my day"}
        </button>
        <button className="btn" disabled={!!busy} onClick={() => setQuiz(true)}>
          {unfinished ? `Quiz me (${unfinished} unfinished)` : "Quiz me"}
        </button>
        {recentExam && !isCoursePack(pack) && (
          <button className="btn" disabled={!!busy} onClick={() => run("Practice exam debrief", debriefPrompt(ctx()))}>
            {busy === "Practice exam debrief" ? "Thinking…" : "Debrief last exam"}
          </button>
        )}
      </div>
      {err && (
        <div className="banner error" role="alert">
          {err.msg} <button className="link" onClick={err.retry}>Try again</button>
        </div>
      )}
      {out && (
        <div className="coach-out">
          <h3>{out.title}</h3>
          <pre className="prose">{out.text}</pre>
        </div>
      )}
      {quiz && <QuizPanel pack={pack} track={track} start={{ kind: "mixed" }} onClose={() => setQuiz(false)} />}
    </section>
  );
}
