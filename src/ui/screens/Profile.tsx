import { useEffect, useMemo, useRef, useState } from "react";
import { courseProgress, finishedCourses, pathOfferOn } from "../../core/courses";
import { computePace } from "../../core/nextSteps";
import { isBundledPack, listPacks, loadPack } from "../../core/packs";
import { derivedTrophies, suggestNext } from "../../core/paths";
import { expiries } from "../../core/renewal";
import { VENDORS, isCertPack, isCoursePack, type CertTrack, type Pack } from "../../core/types";
import { COURSE_TROPHY_XP, EARNED_CERT_XP } from "../../core/xp";
import { AchievementsCard } from "../components/AchievementsCard";
import { CertRenewal } from "../components/CertRenewal";
import { DegreeProfileCard } from "../components/DegreeProfileCard";
import { StartTracks } from "../components/StartTracks";
import type { Screen } from "../../App";
import { useApp } from "../state";
import { useCelebrate } from "../useCelebrate";
import { Tip } from "../components/Tip";
import { DatePicker } from "../components/DatePicker";

/** Level and XP, trophies, every track (active or not, in Today's order), new tracks and "I passed". */
export function Profile({ go }: { go: (s: Screen) => void }) {
  const { data, level, xp, today, dispatch } = useApp();
  const run = useCelebrate();
  const packs = useMemo(() => listPacks(data.customPacks).filter(isCertPack), [data.customPacks]);
  const byId = useMemo(() => new Map(packs.map((p) => [p.id, p])), [packs]);
  /** The track "I passed this exam" was pressed on. */
  const [passing, setPassing] = useState<string | null>(null);
  const [passedDay, setPassedDay] = useState(today);
  const [justPassed, setJustPassed] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  /** The button to focus after the track list changes under the one that was pressed. */
  const [focusId, setFocusId] = useState<string | null>(null);
  useEffect(() => {
    if (!focusId) return;
    document.getElementById(focusId)?.focus();
    setFocusId(null);
  }, [focusId]);

  const earned = data.profile.earned;
  const earnedIds = new Set(earned.map((e) => e.packId));
  const trophies = derivedTrophies(earned);
  const expiry = useMemo(() => new Map(expiries(data, today).map((x) => [x.packId, x])), [data, today]);
  const activeIds = data.profile.activeTrackIds;
  const activePacks = new Set(activeIds.map((id) => data.tracks.find((t) => t.id === id)?.packId));
  const suggestions = suggestNext(earned, packs).filter((s) => !s.shipped || !activePacks.has(s.id));
  const shippedSuggestions = suggestions.filter((s) => s.shipped);
  const laterSuggestions = suggestions.filter((s) => !s.shipped);
  const courseTrophies = [...finishedCourses(data)];
  // Active tracks in Today's order, then the rest.
  const tracks = [
    ...activeIds.flatMap((id) => data.tracks.filter((t) => t.id === id)),
    ...data.tracks.filter((t) => !activeIds.includes(t.id)),
  ].map((t) => ({ t, pack: loadPack(t.packId, data.customPacks) }));
  const passTrack = tracks.find((x) => x.t.id === passing);

  const passed = () => {
    if (!passTrack) return;
    run({ t: "markGoalPassed", on: passedDay || today, trackId: passTrack.t.id });
    setJustPassed(passTrack.pack.name);
    setPassing(null);
  };
  const setActive = (t: CertTrack, on: boolean) => {
    dispatch({ t: "setActiveTracks", ids: on ? [...activeIds, t.id] : activeIds.filter((id) => id !== t.id) });
    setFocusId(`toggle-${t.id}`);
  };
  const move = (t: CertTrack, by: -1 | 1) => {
    const ids = [...activeIds];
    const from = ids.indexOf(t.id);
    const to = from + by;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    dispatch({ t: "setActiveTracks", ids });
    // At either end the pressed button is disabled: go to the other one.
    const end = to === 0 || to === ids.length - 1;
    setFocusId(`${(by < 0) !== end ? "up" : "down"}-${t.id}`);
  };

  const trackRow = ({ t, pack }: { t: CertTrack; pack: Pack }) => {
    const index = activeIds.indexOf(t.id);
    const active = index >= 0;
    const course = isCoursePack(pack);
    const progress = isCoursePack(pack) ? courseProgress(pack, t) : undefined;
    const pct = isCoursePack(pack) ? courseProgress(pack, t).pct : Math.round(computePace(data, pack, t, today).readiness * 100);
    const done = earnedIds.has(t.packId);
    const offer = pathOfferOn(data, pack.id);
    return (
      <li key={t.id} className="goal-row">
        <div className="grow">
          <div className="row">
            <strong>{pack.name}</strong>
            {isCoursePack(pack) && <span className="pill">{pack.platform}</span>}
            {!isBundledPack(pack.id) && !(isCoursePack(pack) && pack.platform === "Custom") && <span className="pill">Custom</span>}
            <span className={`pill${active ? " on-pace" : ""}`}>{active ? "Active" : "Inactive"}</span>
            {t.id === data.profile.viewTrackId && <span className="pill">Viewing</span>}
            {done && <span className="pill">Earned</span>}
          </div>
          <div className="bar" role="progressbar" aria-label={`${course ? "Progress in" : "Readiness for"} ${pack.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <span style={{ width: `${pct}%` }} />
          </div>
          <div className="muted small">
            {progress ? `${progress.done} of ${progress.total} chapters done · ${pct}%`
              : `${pct}% ready · target ${t.targetConfidence}/5 per topic${t.examDate ? ` · exam ${t.examDate}` : ""}`}
          </div>
          {offer && !activePacks.has(offer.id) && (
            <button className="btn small" onClick={() => dispatch({ t: "startCourse", packId: offer.id, on: today })}>Start next: {offer.name}</button>
          )}
        </div>
        <div className="row track-actions">
          {active && (
            <>
              <button id={`up-${t.id}`} className="btn small" aria-label={`Move ${pack.name} up`} disabled={index === 0} onClick={() => move(t, -1)}>Move up</button>
              <button id={`down-${t.id}`} className="btn small" aria-label={`Move ${pack.name} down`} disabled={index === activeIds.length - 1} onClick={() => move(t, 1)}>Move down</button>
              {!course && <button className="btn small" aria-label={`I passed ${pack.name}`} onClick={() => { setPassedDay(today); setPassing(t.id); }}>I passed this exam</button>}
            </>
          )}
          <button id={`toggle-${t.id}`} className="btn small" aria-label={`${active ? "Make inactive" : "Make active"}: ${pack.name}`} onClick={() => setActive(t, !active)}>
            {active ? "Make inactive" : "Make active"}
          </button>
        </div>
      </li>
    );
  };

  return (
    <div className="page">
      <header className="page-head">
        <h1>Profile</h1>
        <Tip id="profile" />
        <p className="muted">Making a track inactive keeps all its progress.</p>
      </header>

      {justPassed && (
        <div className="banner" role="status">
          Passed {justPassed}. It's now a trophy on your profile (+{EARNED_CERT_XP} XP). Pick what's next below.
        </div>
      )}

      <section className="card" aria-labelledby="lvl-h">
        <h2 id="lvl-h">Level {level.level} · {level.title}</h2>
        <div className="bar xp-bar" role="progressbar" aria-label="Progress to next level" aria-valuemin={0} aria-valuemax={level.levelSize} aria-valuenow={level.intoLevel}>
          <span style={{ width: `${Math.round((level.intoLevel / level.levelSize) * 100)}%` }} />
        </div>
        <p className="muted small">{xp.toLocaleString()} XP in total · {level.intoLevel} / {level.levelSize} to the next level</p>
      </section>

      <section className="card" aria-labelledby="trophy-h">
        <h2 id="trophy-h">Trophies</h2>
        {!earned.length && !courseTrophies.length && <p className="muted">No trophies yet. Mark a cert as passed, finish a course, or add certs you already hold.</p>}
        <ul className="plain-list">
          {earned.map((e) => {
            const x = expiry.get(e.packId)!;
            return (
              <li key={e.packId} className="trophy-cert">
                <div className="row">
                  <strong>{byId.get(e.packId)?.name ?? e.packId}</strong>
                  {!isBundledPack(e.packId) && <span className="pill">Custom</span>}
                  <span className="pill">{e.on ? `Earned ${e.on}` : "Earned"}</span>
                  {/* An expired cert keeps its trophy and XP. */}
                  {x.state === "expired" && <span className="pill expired">Expired</span>}
                  <span className="muted small">+{EARNED_CERT_XP} XP</span>
                </div>
                <CertRenewal cert={e} pack={byId.get(e.packId)} expiry={x} />
              </li>
            );
          })}
          {courseTrophies.map((id) => (
            <li key={id} className="row">
              <strong>{loadPack(id, data.customPacks).name}</strong>
              <span className="pill">Course finished</span>
              <span className="muted small">+{COURSE_TROPHY_XP} XP</span>
            </li>
          ))}
          {trophies.map((t) => (
            <li key={t.id} className="row">
              <strong>{t.name}</strong>
              <span className="pill">Combined trophy</span>
              <span className="muted small">+{EARNED_CERT_XP} XP</span>
            </li>
          ))}
        </ul>
        <button className="btn" aria-expanded={editing} onClick={() => setEditing((v) => !v)}>
          {editing ? "Close earned certs" : "Edit earned certs"}
        </button>
        {editing && (
          <div className="sections">
            {VENDORS.map((v) => {
              const list = packs.filter((p) => p.vendor === v);
              if (!list.length) return null;
              return (
                <fieldset key={v} className="setup-group">
                  <legend className="label">{v}</legend>
                  {list.map((p) => {
                    const e = earned.find((x) => x.packId === p.id);
                    return (
                      <div key={p.id} className="row setup-cert">
                        <label className="check-label">
                          <input type="checkbox" checked={!!e} onChange={(ev) => run({ t: "setEarned", packId: p.id, earned: ev.target.checked, on: e?.on })} />
                          <span>{p.name}</span>
                        </label>
                        {!isBundledPack(p.id) && <span className="pill">Custom</span>}
                        {e && (
                          <label className="check-label">
                            <span className="label">Earned on</span>
                            <DatePicker
                              clearable
                              min="1990-01-01"
                              max={today}
                              value={e.on ?? ""}
                              onChange={(on) => dispatch({ t: "setEarned", packId: p.id, earned: true, on: on || undefined })}
                            />
                          </label>
                        )}
                      </div>
                    );
                  })}
                </fieldset>
              );
            })}
          </div>
        )}
      </section>

      <DegreeProfileCard />

      <section className="card" aria-labelledby="goals-h">
        <h2 id="goals-h">Your tracks</h2>
        {!tracks.length && <p className="muted">You haven't started studying anything yet.</p>}
        {tracks.length > 0 && <p className="muted small">Active tracks show on Today in this order.</p>}
        <ul className="plain-list">{tracks.map(trackRow)}</ul>
      </section>

      {(shippedSuggestions.length > 0 || laterSuggestions.length > 0) && (
        <section className="card" aria-labelledby="next-h">
          <h2 id="next-h">Suggested next</h2>
          <ul className="plain-list">
            {shippedSuggestions.map((s) => (
              <li key={s.id} className="row">
                <strong>{s.name}</strong>
                {s.after && <span className="muted small">after {byId.get(s.after)?.name ?? s.after}</span>}
                <button className="btn primary" onClick={() => dispatch({ t: "startCert", packId: s.id })}>Start studying {byId.get(s.id)?.examCode ?? ""}</button>
              </li>
            ))}
            {laterSuggestions.map((s) => (
              <li key={s.id} className="row">
                <strong>{s.name}</strong>
                <span className="pill">Coming later</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <StartTracks go={go} />

      <AchievementsCard />

      {passTrack && (
        <PassDialog
          name={passTrack.pack.name}
          day={passedDay}
          setDay={setPassedDay}
          today={today}
          alreadyEarned={earnedIds.has(passTrack.pack.id)}
          onCancel={() => setPassing(null)}
          onConfirm={passed}
        />
      )}
    </div>
  );
}

function PassDialog(p: { name: string; day: string; setDay: (d: string) => void; today: string; alreadyEarned: boolean; onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<Element | null>(document.activeElement);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    const prev = returnFocus.current;
    return () => (prev as HTMLElement | null)?.focus?.();
  }, []);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") p.onCancel();
    if (e.key === "Tab" && ref.current) {
      const f = ref.current.querySelectorAll<HTMLElement>("button, input");
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && p.onCancel()}>
      <div className="dialog small" role="alertdialog" aria-modal="true" aria-labelledby="pass-title" ref={ref} onKeyDown={onKey}>
        <h2 id="pass-title">Mark {p.name} as passed?</h2>
        <p>It becomes a trophy on your profile{p.alreadyEarned ? "" : ` (+${EARNED_CERT_XP} XP)`}, and it stops being an active track. Your history and progress for it stay.</p>
        <label>
          <span className="label">Passed on</span>
          <DatePicker min="1990-01-01" max={p.today} value={p.day} onChange={p.setDay} />
        </label>
        <div className="actions">
          <button className="btn" onClick={p.onCancel}>Keep studying</button>
          <button className="btn primary" onClick={p.onConfirm}>Mark as passed</button>
        </div>
      </div>
    </div>
  );
}
