/**
 * Degree pieces shared by onboarding, Learn > Degree and Profile: a course's status field, the program comparison and
 * the offer to mark a course's cert earned.
 */
import { useId } from "react";
import { carryOver, isDone } from "../../core/degree";
import { findPack } from "../../core/packs";
import type { Day, DegreeCourse, DegreeCourseState, DegreeCourseStatus, DegreePack, DegreeTrack } from "../../core/types";
import { useApp } from "../state";
import { ConfirmDialog } from "./ConfirmDialog";

export const STATUS_TEXT: Record<DegreeCourseStatus, string> = {
  "not-started": "Not started", "in-progress": "In progress", passed: "Passed", transferred: "Transferred",
};
const STATUSES = Object.keys(STATUS_TEXT) as DegreeCourseStatus[];

/** "4 CUs" (WGU) or "3 credits" (a custom degree from another school). */
export const units = (pack: DegreePack, n: number) => {
  const word = pack.school === "Western Governors University" ? "CU" : "credit";
  return `${n} ${word}${n === 1 ? "" : "s"}`;
};

/**
 * A course's status select, with the day passed (or transferred) beside it. A new pass starts on `today`; nothing is
 * set until the user picks a status. `onChange(null)` sets it back to not started.
 */
export function CourseStatusField({ course, value, today, onChange }: {
  course: DegreeCourse; value?: DegreeCourseState; today: Day; onChange: (s: DegreeCourseState | null) => void;
}) {
  const id = useId();
  const status = value?.status ?? "not-started";
  const set = (next: DegreeCourseStatus) => {
    if (next === "not-started") return onChange(null);
    onChange({ status: next, ...(next === "passed" ? { on: value?.on ?? today } : {}), ...(value?.via ? { via: value.via } : {}) });
  };
  return (
    <span className="row degree-status">
      <label className="sr-only" htmlFor={`${id}-s`}>Status of {course.code} {course.title}</label>
      <select id={`${id}-s`} value={status} onChange={(e) => set(e.target.value as DegreeCourseStatus)}>
        {STATUSES.map((s) => <option key={s} value={s}>{STATUS_TEXT[s]}</option>)}
      </select>
      {value && isDone(value.status) && (
        <>
          <label className="sr-only" htmlFor={`${id}-d`}>{value.status === "passed" ? "Passed on" : "Transferred on"} ({course.code})</label>
          <input id={`${id}-d`} type="date" min="1990-01-01" max={today} value={value.on ?? ""}
            onChange={(e) => onChange({ ...value, ...(e.target.value ? { on: e.target.value } : { on: undefined }) })} />
        </>
      )}
    </span>
  );
}

/**
 * Side by side: what the done courses of one program are worth in each other program (matched by course code, then
 * exact title), and what is left there.
 */
export function DegreeCompare({ from, track, targets }: { from: DegreePack; track: DegreeTrack; targets: DegreePack[] }) {
  const results = targets.map((t) => carryOver(from, track, t));
  if (!results.length) return <p className="muted">No other program to compare with.</p>;
  return (
    <div className="degree-compare">
      <div className="table-wrap">
        <table>
          <caption className="sr-only">Courses done in {from.name} that carry over to each program</caption>
          <thead>
            <tr><th scope="col">Switch to</th><th scope="col">Courses carried</th><th scope="col">Carry over</th><th scope="col">Left to do</th><th scope="col">Done on arrival</th></tr>
          </thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.to.id}>
                <th scope="row">{r.to.name}</th>
                <td className="num">{r.carried.length}</td>
                <td className="num">{units(r.to, r.carriedCUs)}</td>
                <td className="num">{units(r.to, r.remainingCUs)} · {r.remaining.length} courses</td>
                <td className="num">{r.percent}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid two">
        {results.map((r) => (
          <section key={r.to.id} className="degree-carry" aria-label={`Carry over to ${r.to.name}`}>
            <h3>{r.to.name}</h3>
            <div className="label">Carries over</div>
            {r.carried.length ? (
              <ul className="degree-list">
                {r.carried.map((c) => (
                  <li key={c.to.code}>
                    <span className="num">{c.to.code}</span> {c.to.title} <span className="muted small">· {units(r.to, c.to.cus)}{c.by === "title" ? ` · same title as ${c.from.code}` : ""}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="muted small">Nothing done yet carries over.</p>}
            {r.dropped.length > 0 && (
              <>
                <div className="label">Doesn't carry over</div>
                <ul className="degree-list">
                  {r.dropped.map((c) => <li key={c.code}><span className="num">{c.code}</span> {c.title}</li>)}
                </ul>
              </>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

/**
 * Offers to mark the certs a just-passed course is aligned with as earned, one button each. Nothing is marked
 * unless a button is pressed.
 */
export function CertOfferDialog({ course, packIds, on, onClose }: { course: DegreeCourse; packIds: string[]; on?: Day; onClose: () => void }) {
  const { data, dispatch } = useApp();
  const name = (id: string) => findPack(id, data.customPacks)?.name ?? id;
  const left = packIds.filter((id) => !data.profile.earned.some((e) => e.packId === id));
  return (
    <ConfirmDialog title={`Did you earn ${course.cert?.name ?? "the cert"} too?`} onCancel={onClose}>
      <p>{course.title} is aligned with {course.cert?.name}. Mark it earned on your profile only if you passed the cert exam{on ? ` (on ${on})` : ""}.</p>
      <div className="row">
        {left.map((id) => (
          <button key={id} className="btn primary" onClick={() => { dispatch({ t: "setEarned", packId: id, earned: true, ...(on ? { on } : {}) }); if (left.length === 1) onClose(); }}>
            Mark {name(id)} earned
          </button>
        ))}
        <button className="btn" onClick={onClose}>{left.length ? "Not now" : "Close"}</button>
      </div>
    </ConfirmDialog>
  );
}
