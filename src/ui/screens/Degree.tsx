/**
 * Learn > Degree: the pursued degree as a degree plan. Progress in CUs, on-time pace to a target graduation day, the
 * user's terms (six months each) with their courses, every course of the program by area with its status, and what
 * would carry over to the school's other programs.
 */
import { useState } from "react";
import type { Screen } from "../../App";
import { newId } from "../../core/data";
import {
  MIN_TERM_CUS, certOffers, degreePace, degreeProgress, nextTermStart, sortedTerms, termProgress, type PaceStatus,
} from "../../core/degree";
import { listDegrees } from "../../core/packs/degrees";
import type { Day, DegreeCourse, DegreeCourseState, DegreeTerm } from "../../core/types";
import { degreeCourseXp } from "../../core/xp";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { CertOfferDialog, CourseStatusField, DegreeCompare, STATUS_TEXT, units } from "../components/DegreeParts";
import { Tip } from "../components/Tip";
import { useApp } from "../state";
import { useCelebrate } from "../useCelebrate";

const PACE_TEXT: Record<PaceStatus, string> = {
  "no-target": "No target date set",
  done: "Every course is done",
  "target-passed": "The target date has passed",
  "no-term": "No term running now",
  "on-track": "On time",
  behind: "Behind on-time pace",
};

/** Hook for any screen that changes a course's state: celebrates a pass and offers the course's cert. */
export function useCourseChange(trackId: string) {
  const { data } = useApp();
  const run = useCelebrate();
  const [offer, setOffer] = useState<{ course: DegreeCourse; packIds: string[]; on?: Day }>();
  const change = (course: DegreeCourse, state: DegreeCourseState | null) => {
    const was = data.degrees.find((t) => t.id === trackId)?.courses[course.code]?.status;
    run({ t: "setDegreeCourse", trackId, code: course.code, state });
    const packIds = certOffers(data, course);
    if (state?.status === "passed" && was !== "passed" && packIds.length) setOffer({ course, packIds, on: state.on });
  };
  const dialog = offer && <CertOfferDialog {...offer} onClose={() => setOffer(undefined)} />;
  return { change, dialog };
}

export function Degree({ go }: { go: (s: Screen) => void }) {
  const { data, degree, today, dispatch } = useApp();
  const [removing, setRemoving] = useState<DegreeTerm>();
  const { change, dialog } = useCourseChange(degree!.track.id);
  if (!degree) return null;
  const { track, pack } = degree;
  const progress = degreeProgress(pack, track);
  const pace = degreePace(pack, track, today);
  const terms = sortedTerms(track);
  const others = listDegrees(data.customDegrees).filter((d) => d.school === pack.school && d.id !== pack.id);
  const areas = [...new Set(pack.courses.map((c) => c.area ?? "Courses"))];
  const inTerm = new Map(terms.flatMap((t, i) => t.courses.map((code) => [code, i + 1] as const)));

  const setTerm = (term: DegreeTerm) => dispatch({ t: "upsertDegreeTerm", trackId: track.id, term });
  const addTerm = () => setTerm({ id: newId(), start: nextTermStart(track, today), courses: [] });

  return (
    <div className="page">
      <header className="page-head">
        <h1>Degree plan</h1>
        <Tip id="degree" />
        <p className="muted">{pack.school} · {pack.programCode} · catalog {pack.catalogVersion}{pack.catalogDate ? ` (${pack.catalogDate})` : ""}</p>
      </header>

      <section className="card" aria-labelledby="deg-h">
        <h2 id="deg-h">{pack.name}</h2>
        <div className="bar" role="progressbar" aria-label={`Progress in ${pack.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}>
          <span style={{ width: `${progress.percent}%` }} />
        </div>
        <div className="grid two">
          <div>
            <div className="label">Done</div>
            <div className="big">{progress.doneCUs} <small>of {units(pack, progress.totalCUs)} · {progress.percent}%</small></div>
            <div className="muted small">
              {progress.passed} passed · {progress.transferred} transferred · {progress.inProgress} in progress · {units(pack, progress.remainingCUs)} left
            </div>
          </div>
          <div>
            <label>
              <span className="label">Target graduation</span>
              <input type="date" min={today} value={track.targetDate ?? ""}
                onChange={(e) => dispatch({ t: "setDegreeTarget", trackId: track.id, ...(e.target.value ? { targetDate: e.target.value } : {}) })} />
            </label>
            <div className={`pill ${pace.status === "on-track" ? "on-pace" : pace.status === "behind" ? "behind" : ""}`}>{PACE_TEXT[pace.status]}</div>
            {pace.perTerm !== undefined && (
              <div className="muted small">
                Finish {units(pack, pace.perTerm)} a term for {pace.termsLeft} term{pace.termsLeft === 1 ? "" : "s"} to graduate by {track.targetDate}
                {pace.currentCUs !== undefined ? ` · ${units(pack, pace.currentCUs)} in this term` : ""}
                {pack.school === "Western Governors University" ? ` · WGU's minimum is ${MIN_TERM_CUS} a term` : ""}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="terms-h">
        <div className="row">
          <h2 id="terms-h" className="grow">Terms</h2>
          <button className="btn" onClick={addTerm}>Add term</button>
        </div>
        {!terms.length && <p className="muted">No terms yet. Add your current term (six months from its start) and the courses you're enrolled in, to see term progress and pace.</p>}
        {terms.map((term) => {
          const tp = termProgress(pack, track, term, today);
          // A past term lists courses already passed, so any course not yet in a term can be added.
          const addable = pack.courses.filter((c) => !inTerm.has(c.code));
          return (
            <div key={term.id} className="degree-term" role="group" aria-labelledby={`term-${term.id}`}>
              <div className="row">
                <h3 id={`term-${term.id}`} className="grow">Term {tp.number}: <span className="num">{term.start}</span> to <span className="num">{tp.end}</span></h3>
                <span className="muted small num">{tp.doneCUs}/{units(pack, tp.enrolledCUs)} done{today <= tp.end && today >= term.start ? ` · ${tp.daysLeft} days left` : ""}</span>
              </div>
              <div className="bar" role="progressbar" aria-label={`Term ${tp.number} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={tp.percent}>
                <span style={{ width: `${tp.percent}%` }} />
              </div>
              {tp.courses.length > 0 && (
                <div className="table-wrap">
                  <table className="degree-table">
                    <thead><tr><th scope="col">Code</th><th scope="col">Course</th><th scope="col">CUs</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Remove</span></th></tr></thead>
                    <tbody>
                      {tp.courses.map(({ course: c }) => (
                        <tr key={c.code}>
                          <td className="num">{c.code}</td>
                          <th scope="row">{c.title}</th>
                          <td className="num">{c.cus}</td>
                          <td><CourseStatusField course={c} value={track.courses[c.code]} today={today} onChange={(s) => change(c, s)} /></td>
                          <td>
                            <button className="btn small" aria-label={`Remove ${c.title} from term ${tp.number}`}
                              onClick={() => setTerm({ ...term, courses: term.courses.filter((x) => x !== c.code) })}>Remove</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="form-row">
                <label>
                  <span className="label">Term start</span>
                  <input type="date" value={term.start} onChange={(e) => e.target.value && setTerm({ ...term, start: e.target.value })} />
                </label>
                <label>
                  <span className="label">Add a course to this term</span>
                  <select value="" onChange={(e) => e.target.value && setTerm({ ...term, courses: [...term.courses, e.target.value] })}>
                    <option value="">Choose a course…</option>
                    {addable.map((c) => <option key={c.code} value={c.code}>{c.code} {c.title} ({c.cus})</option>)}
                  </select>
                </label>
                <button className="btn" onClick={() => setRemoving(term)}>Delete term</button>
              </div>
            </div>
          );
        })}
      </section>

      <section className="card" aria-labelledby="courses-h">
        <h2 id="courses-h">Courses</h2>
        <p className="muted small">In the program guide's order, by area of study. A passed course pays {degreeCourseXp(3)} XP per 3 {pack.school === "Western Governors University" ? "CUs" : "credits"}, once.</p>
        {areas.map((area) => (
          <div key={area}>
            <h3>{area}</h3>
            <div className="table-wrap">
              <table className="degree-table">
                <thead><tr><th scope="col">Code</th><th scope="col">Course</th><th scope="col">CUs</th><th scope="col">Guide term</th><th scope="col">Your term</th><th scope="col">Status</th></tr></thead>
                <tbody>
                  {pack.courses.filter((c) => (c.area ?? "Courses") === area).map((c) => (
                    <tr key={c.code}>
                      <td className="num">{c.code}</td>
                      <th scope="row">{c.title}{c.cert && <span className="pill" title={`Aligned with ${c.cert.name}`}>{c.cert.name}</span>}{c.elective && <span className="pill">Elective</span>}</th>
                      <td className="num">{c.cus}</td>
                      <td className="num">{c.term ?? ""}</td>
                      <td className="num">{inTerm.get(c.code) ?? ""}</td>
                      <td><CourseStatusField course={c} value={track.courses[c.code]} today={today} onChange={(s) => change(c, s)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </section>

      {others.length > 0 && (
        <section className="card" aria-labelledby="cmp-h">
          <h2 id="cmp-h">If you change programs</h2>
          <p className="muted small">Courses you passed or transferred, matched by course code, then by exact title.</p>
          <DegreeCompare from={pack} track={track} targets={others} />
          <button className="link" onClick={() => go("profile")}>Switch programs on Profile</button>
        </section>
      )}

      {removing && (
        <ConfirmDialog title={`Delete the term starting ${removing.start}?`} alert onCancel={() => setRemoving(undefined)}>
          <p>The term's {removing.courses.length} course{removing.courses.length === 1 ? "" : "s"} keep their status ({removing.courses.map((c) => `${c} ${STATUS_TEXT[track.courses[c]?.status ?? "not-started"].toLowerCase()}`).join(", ") || "none"}); only the term goes.</p>
          <div className="row">
            <button className="btn danger" onClick={() => { dispatch({ t: "deleteDegreeTerm", trackId: track.id, termId: removing.id }); setRemoving(undefined); }}>Delete term</button>
            <button className="btn" onClick={() => setRemoving(undefined)}>Cancel</button>
          </div>
        </ConfirmDialog>
      )}
      {dialog}
    </div>
  );
}
