import { useState } from "react";
import { currentConfidence, lastStudied } from "../../core/confidence";
import { daysBetween } from "../../core/dates";
import { latestDomainScores } from "../../core/sources";
import { courseProgress, nextChapter } from "../../core/courses";
import { rankSubtopics } from "../../core/nextSteps";
import { isBundledPack } from "../../core/packs";
import { isCoursePack, type CertPack, type CertTrack, type Confidence, type CoursePack } from "../../core/types";
import { useApp, useGoal } from "../state";
import { useCelebrate } from "../useCelebrate";
import { Tip } from "../components/Tip";

/** The viewed track's outline: a cert's blueprint with ratings, or a course's chapter checklist. */
export function Blueprint() {
  const { pack, track } = useGoal();
  return isCoursePack(pack) ? <Chapters pack={pack} track={track} /> : <CertBlueprint pack={pack} track={track} />;
}

function Chapters({ pack, track }: { pack: CoursePack; track: CertTrack }) {
  const { today, openLog } = useApp();
  const run = useCelebrate();
  const ticked = track.chaptersDone ?? {};
  const next = nextChapter(pack, track);
  const { done, total, pct } = courseProgress(pack, track);
  return (
    <div className="page">
      <header className="page-head">
        <h1>Blueprint</h1>
        <Tip id="blueprint" />
        <p className="muted">{pack.name} on {pack.platform}: {done} of {total} chapters done ({pct}%).</p>
      </header>
      {pack.domains.map((d) => (
        <section key={d.id} className="card domain" aria-labelledby={`part-${d.id}`}>
          <h2 id={`part-${d.id}`} className="part-head">{d.name}</h2>
          <ul className="subs">
            {pack.subtopics.filter((s) => s.domainId === d.id).map((s) => (
              <li key={s.id}>
                <label className="check-label grow">
                  <input type="checkbox" checked={ticked[s.id] !== undefined}
                    onChange={(e) => run({ t: "tickChapter", trackId: track.id, chapterId: s.id, done: e.target.checked, on: today })} />
                  {/* A custom course's ids stay with their chapters through edits, so number by position. */}
                  <span className="mono muted">{isBundledPack(pack.id) ? s.id : pack.subtopics.indexOf(s) + 1}</span>
                  <span>{s.text}</span>
                  {s.id === next?.id && <span className="pill">Next</span>}
                </label>
                <span className="muted small mono">{ticked[s.id] ? `done ${ticked[s.id]}` : ""}</span>
                <button className="btn small" aria-label={`Log ${s.text}`} onClick={() => openLog({ trackId: track.id, subtopicIds: [s.id] })}>Log</button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function CertBlueprint({ pack, track }: { pack: CertPack; track: CertTrack }) {
  const { data, today, openLog } = useApp();
  const run = useCelebrate();
  const ranked = rankSubtopics(data, pack, track, today);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const scores = latestDomainScores(data, track.id);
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
      </header>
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
