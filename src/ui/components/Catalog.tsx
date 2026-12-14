/**
 * Everything that can be started: certs by vendor (with each vendor's trophies and how to earn them), courses and paths
 * by platform, each group collapsible, with a search. Learn > Start something and Profile both show it.
 */
import { useState, type ReactNode } from "react";
import type { Screen } from "../../App";
import { certCatalog, courseCatalog, type CatalogItem, type CatalogState, type PathEntry } from "../../core/catalog";
import { firstUnfinishedInPath, pathOrder } from "../../core/courses";
import { isBundledPack, listPacks } from "../../core/packs";
import type { CertPack, CoursePack } from "../../core/types";
import { COURSE_TROPHY_XP } from "../../core/xp";
import { useApp } from "../state";
import { CollapsibleGroup, groupId } from "./CollapsibleGroup";
import { ConfirmDialog } from "./ConfirmDialog";
import { CustomCourseDialog } from "./CustomCourseDialog";
import { Select } from "./Select";
import { topicOptions } from "./TopicOptions";

/** "Done up to": the last chapter already finished when joining a course partway. "" is none. */
export function DoneUpTo({ pack, value, onChange, label = "Done up to" }: { pack: CoursePack; value: string; onChange: (id: string) => void; label?: string }) {
  return (
    <Select label={label} value={value} onChange={onChange} options={[{ value: "", label: "Not started yet" }, ...topicOptions(pack)]} />
  );
}

/** Offers to start studying a cert: it joins the active tracks (a cert studied before picks up where it left off). */
export function StartCertDialog({ pack, onClose }: { pack: CertPack; onClose: () => void }) {
  const { dispatch } = useApp();
  return (
    <ConfirmDialog title={pack.name} onCancel={onClose}>
      <p>{pack.domains.length} exam domains, {pack.subtopics.length} topics. Starting adds it to your active tracks on Today; nothing else changes.</p>
      <div className="row">
        <button className="btn primary" onClick={() => { dispatch({ t: "startCert", packId: pack.id }); onClose(); }}>Start studying</button>
        <button className="btn" onClick={onClose}>Cancel</button>
      </div>
    </ConfirmDialog>
  );
}

function StartCourseDialog({ pack, onClose }: { pack: CoursePack; onClose: () => void }) {
  const { dispatch, today } = useApp();
  const [upTo, setUpTo] = useState("");
  return (
    <ConfirmDialog title={pack.name} onCancel={onClose}>
      <div className="form-row"><DoneUpTo pack={pack} value={upTo} onChange={setUpTo} /></div>
      <p className="muted small">Chapters up to the one you pick are ticked. They pay no XP and add no sessions.</p>
      <div className="row">
        <button className="btn primary" onClick={() => { dispatch({ t: "startCourse", packId: pack.id, doneUpTo: upTo || undefined, on: today }); onClose(); }}>Start course</button>
        <button className="btn" onClick={onClose}>Cancel</button>
      </div>
    </ConfirmDialog>
  );
}

function StartPathDialog({ path, onClose }: { path: PathEntry; onClose: () => void }) {
  const { data, dispatch, today } = useApp();
  const [courseId, setCourseId] = useState(() => firstUnfinishedInPath(data, path.id)?.id ?? path.courses[0].id);
  const [upTo, setUpTo] = useState("");
  const current = path.courses.find((c) => c.id === courseId) ?? path.courses[0];
  return (
    <ConfirmDialog title={`${path.name} path`} onCancel={onClose}>
      <div className="form-row">
        <Select label="Course you're on" value={current.id} onChange={(v) => { setCourseId(v); setUpTo(""); }}
          options={path.courses.map((c) => ({ value: c.id, label: `${pathOrder(c, path.id)}. ${c.name}` }))} />
        <DoneUpTo pack={current} value={upTo} onChange={setUpTo} />
      </div>
      <p className="muted small">Courses before the one you're on count as finished, each with its trophy (+{COURSE_TROPHY_XP} XP).</p>
      <div className="row">
        <button className="btn primary" onClick={() => {
          dispatch({ t: "startPath", pathId: path.id, packId: current.id, doneUpTo: upTo || undefined, on: today });
          onClose();
        }}>Start path</button>
        <button className="btn" onClick={onClose}>Cancel</button>
      </div>
    </ConfirmDialog>
  );
}

type Starting = { kind: "cert"; pack: CertPack } | { kind: "course"; pack: CoursePack } | { kind: "path"; path: PathEntry };

const PILL: Record<Exclude<CatalogState, "available">, string> = { studying: "Studying", earned: "Earned", finished: "Finished" };

export function Catalog({ go }: { go: (s: Screen) => void }) {
  const { data, dispatch } = useApp();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [starting, setStarting] = useState<Starting>();
  const [adding, setAdding] = useState(false);
  const packs = listPacks(data.customPacks);
  const certs = certCatalog(data, packs, query);
  const courses = courseCatalog(data, packs, query);
  const searching = query.trim() !== "";

  const blueprint = (packId: string) => {
    const track = data.tracks.find((t) => t.packId === packId && data.profile.activeTrackIds.includes(t.id));
    if (!track) return;
    dispatch({ t: "viewTrack", trackId: track.id });
    go("blueprint");
  };
  /** A group opens on its own while searching, or when it holds something being studied. */
  const group = (key: string, title: string, meta: string, studying: boolean, children: ReactNode) => {
    const shown = searching || (open[key] ?? studying);
    return (
      <CollapsibleGroup key={key} id={groupId("catalog", key)} title={title} meta={meta} level={4} open={shown}
        onToggle={() => setOpen({ ...open, [key]: !shown })}>
        {children}
      </CollapsibleGroup>
    );
  };
  /** The right end of a row: what it is to the user, and what can be done with it. */
  const action = (item: CatalogItem, start: () => void, verb: string) => (
    <>
      {item.state !== "available" && <span className="pill">{PILL[item.state]}</span>}
      {item.state === "studying" && <button className="btn small" onClick={() => blueprint(item.pack.id)}>Open blueprint</button>}
      {item.state === "available" && <button className="btn small" onClick={start}>{verb}</button>}
    </>
  );
  const certRow = (item: CatalogItem<CertPack>) => (
    <li key={item.pack.id} className="catalog-row">
      <span className="grow">{item.pack.name} <span className="muted small num">{item.pack.examCode}</span>
        {!isBundledPack(item.pack.id) && <span className="pill">Custom</span>}</span>
      {action(item, () => setStarting({ kind: "cert", pack: item.pack }), "Start studying")}
    </li>
  );

  return (
    <div className="catalog">
      <div className="form-row">
        <label>
          <span className="label">Find a cert, course or path</span>
          <input type="search" value={query} placeholder="e.g. CCNP, Python, SCOR" onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>
      {!certs.length && !courses.length && <p className="muted">Nothing matches "{query.trim()}". Clear the search to see everything.</p>}

      {certs.length > 0 && <h3>Certs</h3>}
      {certs.map((g) => group(
        `cert-${g.vendor}`, g.vendor,
        `${g.certs.length} ${g.certs.length === 1 ? "cert" : "certs"}${g.trophies.length ? ` · ${g.trophies.length} ${g.trophies.length === 1 ? "trophy" : "trophies"}` : ""}`,
        g.certs.some((c) => c.state === "studying"),
        <>
          {g.trophies.map(({ trophy, how, earned, parts }) => {
            const required = parts.filter((p) => p.required);
            const choices = parts.filter((p) => !p.required);
            return (
              <div key={trophy.id} className="catalog-trophy" aria-label={`${trophy.name} trophy`} role="group">
                <div className="catalog-row">
                  <strong className="grow">{trophy.name} <span className="pill">Trophy</span></strong>
                  {earned && <span className="pill">Earned</span>}
                </div>
                {how && <p className="muted small">{how}.</p>}
                {!earned && (
                  <>
                    {choices.length > 0 && <span className="label">Pass</span>}
                    <ul className="catalog-list">{required.map(certRow)}</ul>
                    {choices.length > 0 && <span className="label">And one of</span>}
                    <ul className="catalog-list">{choices.map(certRow)}</ul>
                  </>
                )}
              </div>
            );
          })}
          {g.certs.length > 0 && <ul className="catalog-list">{g.certs.map(certRow)}</ul>}
        </>,
      ))}

      {courses.length > 0 && <h3>Courses and paths</h3>}
      {courses.map((g) => group(
        `course-${g.platform}`, g.platform,
        `${g.courses.length} ${g.courses.length === 1 ? "course" : "courses"}${g.paths.length ? ` · ${g.paths.length} ${g.paths.length === 1 ? "path" : "paths"}` : ""}`,
        g.courses.some((c) => c.state === "studying"),
        <>
          {g.paths.length > 0 && (
            <>
              <span className="label">Paths</span>
              <ul className="catalog-list">
                {g.paths.map((p) => (
                  <li key={p.id} className="catalog-row">
                    <span className="grow">{p.name} <span className="muted small">· {p.courses.length} courses</span></span>
                    {p.finished ? <span className="pill">Finished</span>
                      : <button className="btn small" onClick={() => setStarting({ kind: "path", path: p })}>Start path</button>}
                  </li>
                ))}
              </ul>
              {g.courses.length > 0 && <span className="label">Courses</span>}
            </>
          )}
          <ul className="catalog-list">
            {g.courses.map((item) => (
              <li key={item.pack.id} className="catalog-row">
                <span className="grow">{item.pack.name}</span>
                {action(item, () => setStarting({ kind: "course", pack: item.pack }), "Start course")}
              </li>
            ))}
          </ul>
        </>,
      ))}

      <p className="muted small">Course not listed, such as one in the Mimo app? Add it with its chapter list.</p>
      <div className="row"><button className="btn" onClick={() => setAdding(true)}>Add a custom course</button></div>

      {starting?.kind === "cert" && <StartCertDialog pack={starting.pack} onClose={() => setStarting(undefined)} />}
      {starting?.kind === "course" && <StartCourseDialog pack={starting.pack} onClose={() => setStarting(undefined)} />}
      {starting?.kind === "path" && <StartPathDialog path={starting.path} onClose={() => setStarting(undefined)} />}
      {adding && (
        // The new course comes up ready to start, with "Done up to".
        <CustomCourseDialog onClose={() => setAdding(false)} onSaved={(p) => setStarting({ kind: "course", pack: p })} />
      )}
    </div>
  );
}
