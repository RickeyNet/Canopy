/**
 * Profile's degree card: the pursued degree, switching programs (passed courses that carry over stay passed; the old
 * track is kept, never deleted), degree tracks kept from before, and starting one.
 */
import { useState } from "react";
import { degreeProgress, degreeTracks } from "../../core/degree";
import { groupDegrees, listDegrees, schoolLabel } from "../../core/packs/degrees";
import type { DegreePack } from "../../core/types";
import { useApp } from "../state";
import { useCelebrate } from "../useCelebrate";
import { ConfirmDialog } from "./ConfirmDialog";
import { CustomDegreeDialog } from "./CustomDegreeDialog";
import { DegreePlanImport } from "./DegreePlanImport";
import { DegreeCompare, units } from "./DegreeParts";

export function DegreeProfileCard() {
  const { data, degree, dispatch } = useApp();
  const run = useCelebrate();
  const all = listDegrees(data.customDegrees);
  const others = all.filter((d) => d.id !== degree?.pack.id);
  const [query, setQuery] = useState("");
  const [picked, setTarget] = useState(others[0]?.id ?? "");
  const [confirm, setConfirm] = useState<"switch" | "stop">();
  const [adding, setAdding] = useState<"list" | "upload" | false>(false);
  const [chosen, setStartId] = useState("");
  // Programs grouped by school and level, narrowed by the search box; a choice the search hides is no choice.
  const shownOthers = groupDegrees(others, query);
  const shownAll = groupDegrees(all, query);
  const has = (groups: typeof shownAll, id: string) => groups.some((g) => g.programs.some((d) => d.id === id));
  const target = has(shownOthers, picked) ? picked : shownOthers[0]?.programs[0]?.id ?? "";
  const startId = has(shownAll, chosen) ? chosen : "";
  const kept = degreeTracks(data).filter((x) => x.track.id !== degree?.track.id);
  const to = others.find((d) => d.id === target);
  const added = (pack: DegreePack) => { setQuery(""); if (!degree) setStartId(pack.id); else setTarget(pack.id); };
  const label = (d: DegreePack) => `${d.name} (${schoolLabel(d.school)}, ${d.programCode})`;
  const options = (groups: typeof shownAll) => groups.map((g) => (
    <optgroup key={`${g.school}|${g.level}`} label={`${schoolLabel(g.school)} · ${g.level}`}>
      {g.programs.map((d) => <option key={d.id} value={d.id}>{label(d)}</option>)}
    </optgroup>
  ));
  const search = all.length > 6 && (
    <label>
      <span className="label">Find a program</span>
      <input type="search" value={query} placeholder="e.g. cloud, BSIT" onChange={(e) => setQuery(e.target.value)} />
    </label>
  );

  return (
    <section className="card" aria-labelledby="degree-h">
      <h2 id="degree-h">Degree</h2>
      {degree ? (
        <>
          <div className="row">
            <strong className="grow">{degree.pack.name}</strong>
            <span className="pill on-pace">Pursuing</span>
          </div>
          {(() => {
            const p = degreeProgress(degree.pack, degree.track);
            return (
              <>
                <div className="bar" role="progressbar" aria-label={`Progress in ${degree.pack.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.percent}>
                  <span style={{ width: `${p.percent}%` }} />
                </div>
                <div className="muted small">{degree.pack.school} · {p.doneCUs} of {units(degree.pack, p.totalCUs)} done · {p.passed} passed, {p.transferred} transferred · {p.percent}%</div>
              </>
            );
          })()}
          {others.length > 0 && (
            <>
              <h3>Switch programs</h3>
              <div className="form-row">
                {search}
                <label>
                  <span className="label">Program to switch to</span>
                  <select value={target} onChange={(e) => setTarget(e.target.value)}>
                    {!shownOthers.length && <option value="">No program matches</option>}
                    {options(shownOthers)}
                  </select>
                </label>
              </div>
              {to && <DegreeCompare from={degree.pack} track={degree.track} targets={[to]} />}
              <div className="row">
                {to && <button className="btn primary" onClick={() => setConfirm("switch")}>Switch to {to.name}</button>}
                <button className="btn" onClick={() => setConfirm("stop")}>Stop pursuing</button>
              </div>
            </>
          )}
        </>
      ) : (
        <>
          <p className="muted">Track a college degree course by course: terms, CUs and on-time pace.</p>
          <div className="form-row">
            {search}
            <label>
              <span className="label">Degree program</span>
              <select value={startId} onChange={(e) => setStartId(e.target.value)}>
                <option value="">{shownAll.length ? "Choose a program…" : "No program matches"}</option>
                {options(shownAll)}
              </select>
            </label>
            <button className="btn primary" disabled={!startId} onClick={() => dispatch({ t: "startDegree", packId: startId })}>Start degree</button>
          </div>
        </>
      )}
      <div className="row">
        <button className="link" onClick={() => setAdding("upload")}>Upload your degree plan</button>
        <button className="link" onClick={() => setAdding("list")}>Add a custom degree</button>
      </div>

      {kept.length > 0 && (
        <>
          <h3>Earlier degree tracks</h3>
          <p className="muted small">Kept as they were, with every course's status.</p>
          <ul className="plain-list">
            {kept.map(({ track, pack }) => {
              const p = degreeProgress(pack, track);
              return (
                <li key={track.id} className="goal-row">
                  <div className="grow">
                    <strong>{pack.name}</strong>
                    <div className="muted small">{pack.school} · {p.doneCUs} of {units(pack, p.totalCUs)} done · {p.percent}%</div>
                  </div>
                  <button className="btn small" aria-label={`Pursue ${pack.name} again`} onClick={() => dispatch({ t: "setActiveDegree", trackId: track.id })}>Pursue again</button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {confirm === "switch" && degree && to && (
        <ConfirmDialog title={`Switch to ${to.name}?`} onCancel={() => setConfirm(undefined)}>
          <p>
            Courses you passed or transferred that {to.name} also has stay done there, with their days. Your {degree.pack.name} track is kept as it is,
            and you can pursue it again from this card.
          </p>
          <div className="row">
            <button className="btn primary" onClick={() => { run({ t: "switchDegree", fromTrackId: degree.track.id, packId: to.id }); setConfirm(undefined); }}>Switch programs</button>
            <button className="btn" onClick={() => setConfirm(undefined)}>Cancel</button>
          </div>
        </ConfirmDialog>
      )}
      {confirm === "stop" && degree && (
        <ConfirmDialog title={`Stop pursuing ${degree.pack.name}?`} onCancel={() => setConfirm(undefined)}>
          <p>Today and Learn stop showing it. Every course's status is kept, and you can pursue it again from this card.</p>
          <div className="row">
            <button className="btn danger" onClick={() => { dispatch({ t: "setActiveDegree" }); setConfirm(undefined); }}>Stop pursuing</button>
            <button className="btn" onClick={() => setConfirm(undefined)}>Cancel</button>
          </div>
        </ConfirmDialog>
      )}
      {adding === "list" && <CustomDegreeDialog onClose={() => setAdding(false)} onSaved={added} />}
      {adding === "upload" && <DegreePlanImport onClose={() => setAdding(false)} onSaved={added} />}
    </section>
  );
}
