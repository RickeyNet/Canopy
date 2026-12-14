import { ACHIEVEMENT_GROUPS, type AchievementGroup } from "../../core/achievements";
import { useApp } from "../state";
import { AchievementIcon } from "./AchievementIcon";

const GROUPS: Record<AchievementGroup, string> = { study: "Study", focus: "Focus", fitness: "Fitness", work: "Work" };

/** Every achievement as a badge, unlocked or locked with its progress. */
export function AchievementsCard() {
  const { achievements } = useApp();
  const unlocked = achievements.filter((a) => a.unlocked).length;
  return (
    <section className="card" aria-labelledby="ach-h">
      <h2 id="ach-h">Achievements</h2>
      <p className="muted small">{unlocked} of {achievements.length} unlocked. They are for the record and award no XP.</p>
      {ACHIEVEMENT_GROUPS.map((g) => (
        <div key={g}>
          <h3>{GROUPS[g]}</h3>
          <ul className="badges">
            {achievements.filter((a) => a.group === g).map((a) => (
              <li key={a.id} className={`badge${a.unlocked ? " unlocked" : ""}`}>
                <div className="badge-head">
                  <AchievementIcon id={a.id} unlocked={a.unlocked} />
                  <strong className="grow">{a.name}</strong>
                  <span className="pill">{a.unlocked ? "Unlocked" : "Locked"}</span>
                </div>
                <div className="muted small">{a.description}</div>
                {!a.unlocked && (
                  <div className="badge-progress">
                    <div className="bar" role="progressbar" aria-label={`Progress to ${a.name}`} aria-valuemin={0} aria-valuemax={a.need} aria-valuenow={a.have}>
                      <span style={{ width: `${(a.have / a.need) * 100}%` }} />
                    </div>
                    <div className="muted small num">{a.have.toLocaleString()} / {a.need.toLocaleString()}</div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
