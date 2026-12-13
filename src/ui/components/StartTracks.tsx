/** Profile's three ways to add a track: another cert, a course, or a path of courses. */
import { useState } from "react";
import { coursePaths, firstUnfinishedInPath } from "../../core/courses";
import { isBundledPack, listPacks } from "../../core/packs";
import { isCertPack, isCoursePack, type CoursePack } from "../../core/types";
import { COURSE_TROPHY_XP } from "../../core/xp";
import { useApp } from "../state";
import { CustomCourseDialog } from "./CustomCourseDialog";
import { TopicOptions } from "./TopicOptions";

/** "Done up to": the last chapter already finished when joining a course partway. "" is none. */
export function DoneUpTo({ pack, value, onChange, label = "Done up to" }: { pack: CoursePack; value: string; onChange: (id: string) => void; label?: string }) {
  return (
    <label>
      <span className="label">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Not started yet</option>
        <TopicOptions pack={pack} />
      </select>
    </label>
  );
}

export function StartTracks() {
  const { data } = useApp();
  const packs = listPacks(data.customPacks);
  const activePacks = new Set(data.profile.activeTrackIds.map((id) => data.tracks.find((t) => t.id === id)?.packId));
  const earned = new Set(data.profile.earned.map((e) => e.packId));
  const certs = packs.filter(isCertPack).filter((p) => !earned.has(p.id) && !activePacks.has(p.id));
  const courses = packs.filter(isCoursePack).filter((p) => !activePacks.has(p.id));
  const paths = coursePaths(packs);

  return (
    <>
      {certs.length > 0 && <StartCert certs={certs} />}
      <StartCourse courses={courses} none={!packs.some(isCoursePack)} />
      {paths.length > 0 && <StartPath paths={paths} />}
    </>
  );
}

function StartCert({ certs }: { certs: { id: string; name: string; examCode: string }[] }) {
  const { dispatch } = useApp();
  const [picked, setPicked] = useState("");
  const id = certs.some((c) => c.id === picked) ? picked : "";
  return (
    <section className="card" aria-labelledby="more-h">
      <h2 id="more-h">Study another cert</h2>
      <div className="form-row">
        <label>
          <span className="label">Cert</span>
          <select value={id} onChange={(e) => setPicked(e.target.value)}>
            <option value="" disabled>Choose a cert</option>
            {certs.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.examCode}){isBundledPack(p.id) ? "" : " · Custom"}</option>)}
          </select>
        </label>
        <button className="btn" disabled={!id} onClick={() => { dispatch({ t: "startCert", packId: id }); setPicked(""); }}>Start studying</button>
      </div>
      <p className="muted small">It joins your active tracks. A cert you studied before picks up where you left off.</p>
    </section>
  );
}

function StartCourse({ courses, none }: { courses: CoursePack[]; none: boolean }) {
  const { dispatch, today } = useApp();
  const [picked, setPicked] = useState("");
  const [upTo, setUpTo] = useState("");
  const pack = courses.find((c) => c.id === picked);
  const [adding, setAdding] = useState(false);
  return (
    <section className="card" aria-labelledby="course-h">
      <h2 id="course-h">Start a course</h2>
      {!courses.length ? (
        <p className="muted">{none ? "No courses to start. Add your own below, or import one in Settings → Packs." : "Every course you have is already active."}</p>
      ) : (
        <>
          <div className="form-row">
            <label>
              <span className="label">Course</span>
              <select value={pack?.id ?? ""} onChange={(e) => { setPicked(e.target.value); setUpTo(""); }}>
                <option value="" disabled>Choose a course</option>
                {courses.map((p) => <option key={p.id} value={p.id}>{p.name}{p.name.startsWith(`${p.platform}:`) ? "" : ` (${p.platform})`}</option>)}
              </select>
            </label>
            {pack && <DoneUpTo pack={pack} value={upTo} onChange={setUpTo} />}
            <button className="btn" disabled={!pack} onClick={() => {
              dispatch({ t: "startCourse", packId: pack!.id, doneUpTo: upTo || undefined, on: today });
              setPicked("");
              setUpTo("");
            }}>Start course</button>
          </div>
          <p className="muted small">Chapters up to the one you pick are ticked. They pay no XP and add no sessions.</p>
        </>
      )}
      <p className="muted small">Course not listed, such as one in the Mimo app? Add it with its chapter list.</p>
      <button className="btn" onClick={() => setAdding(true)}>Add a custom course</button>
      {adding && (
        // The new course comes up picked, ready for "Done up to" and Start course.
        <CustomCourseDialog onClose={() => setAdding(false)} onSaved={(p) => { setPicked(p.id); setUpTo(""); }} />
      )}
    </section>
  );
}

function StartPath({ paths }: { paths: ReturnType<typeof coursePaths> }) {
  const { data, dispatch, today } = useApp();
  const [pathId, setPathId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [upTo, setUpTo] = useState("");
  const path = paths.find((p) => p.id === pathId);
  const current = path?.courses.find((c) => c.id === courseId) ?? (path && firstUnfinishedInPath(data, path.id));
  return (
    <section className="card" aria-labelledby="path-h">
      <h2 id="path-h">Start a path</h2>
      <div className="form-row">
        <label>
          <span className="label">Path</span>
          <select value={path?.id ?? ""} onChange={(e) => { setPathId(e.target.value); setCourseId(""); setUpTo(""); }}>
            <option value="" disabled>Choose a path</option>
            {paths.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.courses.length} courses)</option>)}
          </select>
        </label>
        {path && current && (
          <>
            <label>
              <span className="label">Course you're on</span>
              <select value={current.id} onChange={(e) => { setCourseId(e.target.value); setUpTo(""); }}>
                {path.courses.map((c) => <option key={c.id} value={c.id}>{c.path!.order}. {c.name}</option>)}
              </select>
            </label>
            <DoneUpTo pack={current} value={upTo} onChange={setUpTo} />
          </>
        )}
        <button className="btn" disabled={!current} onClick={() => {
          dispatch({ t: "startPath", pathId: path!.id, packId: current!.id, doneUpTo: upTo || undefined, on: today });
          setPathId("");
          setCourseId("");
          setUpTo("");
        }}>Start path</button>
      </div>
      {path && !current && <p className="muted small">You've finished every course in this path.</p>}
      <p className="muted small">Courses before the one you're on count as finished, each with its trophy (+{COURSE_TROPHY_XP} XP).</p>
    </section>
  );
}
