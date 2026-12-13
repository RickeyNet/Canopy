/** Today's card for the pursued degree: overall CUs, the current term's progress and the next course. */
import type { Screen } from "../../App";
import { currentTerm, degreePace, degreeProgress, nextCourse, termProgress } from "../../core/degree";
import type { DegreePack, DegreeTrack } from "../../core/types";
import { useApp } from "../state";
import { STATUS_TEXT, units } from "./DegreeParts";

export function DegreeCard({ track, pack, go }: { track: DegreeTrack; pack: DegreePack; go: (s: Screen) => void }) {
  const { today } = useApp();
  const progress = degreeProgress(pack, track);
  const term = currentTerm(track, today);
  const tp = term && termProgress(pack, track, term, today);
  const next = nextCourse(pack, track, today);
  const pace = degreePace(pack, track, today);
  const head = `degree-${track.id}`;
  return (
    <section className="card" aria-labelledby={head}>
      <div className="row">
        <h2 id={head} className="grow">{pack.name}</h2>
        <span className="muted small mono">{pack.programCode} · {progress.percent}%</span>
      </div>
      <div className="bar" role="progressbar" aria-label={`Progress in ${pack.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}>
        <span style={{ width: `${progress.percent}%` }} />
      </div>
      <div className="grid two">
        <div>
          <div className="label">{tp ? `Term ${tp.number}` : "Term"}</div>
          {tp ? (
            <>
              <div className="big">{tp.doneCUs}/{tp.enrolledCUs} <small>CUs this term</small></div>
              <div className="muted small">{tp.daysLeft} days left · ends <span className="num">{tp.end}</span>
                {pace.perTerm !== undefined ? ` · on-time pace ${pace.perTerm} a term` : ""}</div>
            </>
          ) : (
            <>
              <div className="big small-big">No term running</div>
              <button className="link" onClick={() => go("degree")}>Add your term</button>
            </>
          )}
        </div>
        <div>
          <div className="label">Next course</div>
          {next ? (
            <>
              <div className="big small-big"><span className="num">{next.code}</span> {next.title}</div>
              <div className="muted small">{units(pack, next.cus)} · {STATUS_TEXT[track.courses[next.code]?.status ?? "not-started"]}</div>
            </>
          ) : <div className="big small-big">Every course is done</div>}
        </div>
      </div>
      <div className="muted small">{progress.doneCUs} of {units(pack, progress.totalCUs)} done · {units(pack, progress.remainingCUs)} left</div>
      <button className="link" onClick={() => go("degree")}>Open degree plan</button>
    </section>
  );
}
