import type { Screen } from "../../App";
import { listPacks } from "../../core/packs";
import { examFocus, QUEST_XP, questProgress } from "../../core/quests";
import { expiringSoon } from "../../core/renewal";
import { isCoursePack, type Quest } from "../../core/types";
import { nextWorkTask, taskMinutes } from "../../core/work";
import { paidQuests } from "../../core/xp";
import { useApp, type Studied } from "../state";
import { CoachCard } from "../components/CoachCard";
import { TodayTotalsCard } from "../components/TodayTotalsCard";
import { CertCard, CourseCard } from "../components/TrackCards";
import { DegreeCard } from "../components/DegreeCard";
import { Tip } from "../components/Tip";

export function Today({ go, startFocus, startStudy }: {
  go: (s: Screen) => void;
  startFocus: (taskId: string) => void;
  startStudy: (trackId: string, subtopicId: string) => void;
}) {
  const { level, streak, data, xp, today, active, goal, degree, dispatch } = useApp();
  const paid = paidQuests(data);
  const task = nextWorkTask(data);
  const soon = expiringSoon(data, today);
  const certName = (id: string) => listPacks(data.customPacks).find((p) => p.id === id)?.name ?? id;
  // Today's quests of the active tracks, in the tracks' order.
  const focus = examFocus(data, today);
  const focusName = focus && active.find((a) => a.track.id === focus.track.id)?.pack.name;
  const quests = active.flatMap((a) => data.quests.filter((q) => q.day === today && q.trackId === a.track.id).map((q) => ({ q, ...a })));

  const questNote = (q: Quest, p: { value: number; done: boolean }) => {
    if (p.done) return paid.has(q.id) ? `+${QUEST_XP} XP` : "Done (daily quest XP reached)";
    if (q.kind === "raise-weak") return "";
    const value = Math.min(p.value, q.target);
    return q.kind === "course-chapter" ? `${value}/${q.target} logged and ticked` : `${value}/${q.target} min`;
  };
  const view = (trackId: string) => (s: Screen) => { dispatch({ t: "viewTrack", trackId }); go(s); };
  const card = ({ track, pack }: Studied) =>
    isCoursePack(pack)
      ? <CourseCard key={track.id} track={track} pack={pack} view={view(track.id)} startStudy={startStudy} />
      : <CertCard key={track.id} track={track} pack={pack} view={view(track.id)} />;

  return (
    <div className="page">
      <header className="page-head">
        <h1>Today</h1>
        <Tip id="today" />
        <p className="muted">{active.length === 1 ? "1 active track" : `${active.length} active tracks`}{degree ? ` · ${degree.pack.programCode} degree` : ""}</p>
      </header>

      {soon.length > 0 && (
        <div className="banner warn" role="status">
          {soon.map((x) => (
            <div key={x.packId}>
              {certName(x.packId)} expires {x.expires} ({x.daysLeft === 0 ? "today" : `${x.daysLeft} day${x.daysLeft === 1 ? "" : "s"} left`}).
            </div>
          ))}
          <button className="link" onClick={() => go("profile")}>Renew on Profile</button>
        </div>
      )}

      <section className="grid two">
        <div className="card">
          <div className="label">Level {level.level} · {level.title}</div>
          <div className="bar xp-bar" role="progressbar" aria-label="Progress to next level" aria-valuemin={0} aria-valuemax={level.levelSize} aria-valuenow={level.intoLevel}>
            <span style={{ width: `${(level.intoLevel / level.levelSize) * 100}%` }} />
          </div>
          <div className="muted mono">{level.intoLevel} / {level.levelSize} XP · {xp} total</div>
        </div>
        <div className="card">
          <div className="label">Streak</div>
          <div className="big">{streak.current} <small>days</small></div>
          <div className="muted small">
            {streak.activeToday ? "Today counts ✓" : "Log 15+ min or finish a quest to keep it"} · best {streak.best}
            {streak.freezes > 0 && ` · ${streak.freezes} freeze${streak.freezes > 1 ? "s" : ""}`}
          </div>
        </div>
      </section>

      {degree && <DegreeCard track={degree.track} pack={degree.pack} go={go} />}

      {active.length > 0 && (
        <section className="card">
          <h2>Daily quests</h2>
          {focusName && (
            <p className="muted small">
              {focus!.daysLeft === 0 ? `${focusName} exam today` : `${focusName} exam in ${focus!.daysLeft} day${focus!.daysLeft === 1 ? "" : "s"}`}:
              {" "}every quest is for it until then, with longer study targets.
            </p>
          )}
          <ul className="quests">
            {quests.map(({ q, pack }) => {
              const p = questProgress(q, data, pack);
              return (
                <li key={q.id} className={p.done ? "done" : ""}>
                  <span className="check" aria-hidden>{p.done ? "✓" : ""}</span>
                  <span className="grow">
                    {q.label}
                    {/* A course quest names its course already. */}
                    {active.length > 1 && !isCoursePack(pack) && <span className="pill">{pack.examCode}</span>}
                  </span>
                  <span className="muted small">{questNote(q, p)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {active.map(card)}

      <TodayTotalsCard title="Focus and breaks today" />

      <section className="card">
        <h2>Next work task</h2>
        {task ? (
          <div className="row">
            <div className="grow">
              <div>{task.title} <span className="pill">{task.status}</span></div>
              <div className="muted mono">
                {data.projects.find((p) => p.id === task.projectId)?.name} · {task.due ? `Due ${task.due}` : "No due date"} · {taskMinutes(data).get(task.id) ?? 0} min focused
              </div>
            </div>
            <button className="btn" onClick={() => startFocus(task.id)}>Start focus</button>
          </div>
        ) : (
          <p className="muted">No open work tasks.</p>
        )}
        <button className="link" onClick={() => go("tasks")}>{task ? "See all work" : "Add a work task"}</button>
      </section>

      {goal && <CoachCard key={goal.track.id} />}
    </div>
  );
}
