import { useEffect, useMemo, useRef, useState } from "react";
import {
  NO_PROGRESS, canStart, chosenDegree, compareOptions, completeEarlier, courseGroups, courseOptions, courseState, degreeOptions,
  earlierToComplete, followPath, heldOptions, initialPlan, onboardingSteps, planChoices, plannedTicks, progressPacks, pursuitOptions,
  scoreProblem, setCourseState, skipProgress, startActions, studyOptions, topicRating,
  OTHER_SCHOOL, type CourseState, type OnboardingPlan, type OnboardingStep,
} from "../../core/onboarding";
import { isBundledPack, listPacks } from "../../core/packs";
import { degreeSchools, groupDegrees, listDegrees, schoolLabel } from "../../core/packs/degrees";
import { isDone } from "../../core/degree";
import { suggestNext } from "../../core/paths";
import { IT_TRAINING_PLATFORMS, VENDORS, isCertPack, isCoursePack, type CertPack, type CoursePack, type DegreePack, type DegreeTrack } from "../../core/types";
import { CollapsibleGroup, groupId } from "../components/CollapsibleGroup";
import { ProgressStep } from "../components/ProgressStep";
import { CourseStatusField, DegreeCompare, units } from "../components/DegreeParts";
import { CustomDegreeDialog } from "../components/CustomDegreeDialog";
import { DegreePlanImport } from "../components/DegreePlanImport";
import { useApp } from "../state";
import { COURSE_TROPHY_XP } from "../../core/xp";
import { DatePicker } from "../components/DatePicker";
import { Select } from "../components/Select";

const STEP_NAME: Record<OnboardingStep, string> = {
  pursue: "Pursuing",
  degree: "Degree",
  compare: "Compare",
  held: "Certs held",
  studying: "Studying",
  courses: "Courses",
  progress: "Progress",
  review: "Review",
};

/**
 * First-run onboarding, one step at a time: what the user is pursuing, certs held, certs being studied, courses
 * being taken, progress on each of those (one at a time), then a review. Nothing is picked by default. Shown whenever no track is active.
 */
export function Setup() {
  const { dispatch, today, data } = useApp();
  const packs = useMemo(() => listPacks(data.customPacks), [data.customPacks]);
  const degrees = useMemo(() => listDegrees(data.customDegrees), [data.customDegrees]);
  // Earned certs from a passed goal stay ticked, so setup after "I passed" keeps them.
  // A draft saved earlier (the app was closed partway) picks up where it left off.
  const [plan, setPlan] = useState<OnboardingPlan>(() => data.setupDraft?.plan ?? initialPlan(data.profile.earned, packs));
  const [step, setStep] = useState<OnboardingStep>(() => data.setupDraft?.step ?? "pursue");
  const steps = onboardingSteps(packs, plan, degrees);
  const at = Math.max(0, steps.indexOf(step));
  const current = steps[at];
  // The progress step shows one picked cert or course at a time.
  const [item, setItem] = useState(() => data.setupDraft?.item ?? 0);
  const items = progressPacks(packs, plan);
  const itemAt = Math.min(item, Math.max(0, items.length - 1));
  const shown = current === "progress" ? items[itemAt] : undefined;
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  // Every change is kept in the data file (autosaved), so closing the app mid-setup loses nothing.
  const restored = useRef(true);
  useEffect(() => {
    if (restored.current) {
      restored.current = false;
      return;
    }
    dispatch({ t: "saveSetupDraft", draft: { plan, step, item } });
  }, [plan, step, item, dispatch]);

  // Move focus to the new step's heading so keyboard and screen-reader users land on it (not on first render).
  useEffect(() => {
    if (moved.current) heading.current?.focus();
    moved.current = true;
  }, [current, shown?.id]);

  const ready = canStart(packs, plan, degrees);
  // Entering the progress step starts at its first item going forward, its last coming back.
  const go = (i: number) => {
    const next = steps[Math.min(Math.max(i, 0), steps.length - 1)];
    if (next === "progress") setItem(i < at ? items.length - 1 : 0);
    setStep(next);
  };
  const back = () => (shown && itemAt > 0 ? setItem(itemAt - 1) : go(at - 1));
  const forward = () => (shown && itemAt < items.length - 1 ? setItem(itemAt + 1) : go(at + 1));
  const skip = () => {
    setPlan((p) => skipProgress(p, shown!.id));
    forward();
  };
  const update = (f: (p: OnboardingPlan) => OnboardingPlan) => setPlan((p) => f(p));
  const start = () => {
    const actions = startActions(packs, plan, today, data, undefined, degrees);
    for (const a of actions) dispatch(a);
    if (actions.length) dispatch({ t: "saveSetupDraft", draft: null });
  };
  const badScore = !!shown && !isCoursePack(shown) && !!scoreProblem(shown, plan.progress[shown.id] ?? NO_PROGRESS, today);
  const nextBlocked = (current === "pursue" && !plan.pursuing.length) || badScore;

  return (
    <div className="page">
      <header className="page-head">
        <h1>Get started</h1>
        <p className="muted">Pick what you're studying. Today, quests and the coach follow it.{data.tracks.length > 0 && " Or make an earlier track active again on Profile."}</p>
      </header>

      <nav aria-label="Onboarding steps">
        <ol className="onboard-steps">
          {steps.map((s, i) => (
            <li key={s} className={i === at ? "current" : i < at ? "done" : undefined} aria-current={i === at ? "step" : undefined}>
              <span className="num">{i + 1}</span> {STEP_NAME[s]}
            </li>
          ))}
        </ol>
      </nav>

      <form
        className="card onboard-card"
        aria-labelledby="step-h"
        onSubmit={(e) => {
          e.preventDefault();
          if (current === "review") { if (ready) start(); }
          else if (!nextBlocked) forward();
        }}
      >
        {current === "pursue" && <PursueStep plan={plan} update={update} heading={heading} />}
        {current === "degree" && <DegreeStep plan={plan} update={update} heading={heading} degrees={degrees} />}
        {current === "compare" && <CompareStep plan={plan} heading={heading} degrees={degrees} />}
        {current === "held" && <HeldStep plan={plan} update={update} heading={heading} certs={heldOptions(packs, plan)} />}
        {current === "studying" && <StudyingStep plan={plan} update={update} heading={heading} certs={studyOptions(packs, plan)} packs={packs} />}
        {current === "courses" && <CoursesStep plan={plan} update={update} heading={heading} courses={courseOptions(packs, plan)} />}
        {shown && (
          <>
            <StepHead heading={heading} title={`Where you are: ${shown.name}`}>
              <span className="num">{itemAt + 1}</span> of <span className="num">{items.length}</span>. All optional.
            </StepHead>
            {/* Keyed so each cert or course opens collapsed. */}
            <ProgressStep key={shown.id} pack={shown} plan={plan} update={update} />
          </>
        )}
        {current === "review" && <ReviewStep plan={plan} heading={heading} packs={packs} ready={ready} degree={chosenDegree(plan, degrees)} />}

        <div className="row onboard-nav">
          {at > 0 && <button type="button" className="btn" onClick={back}>Go back</button>}
          <span className="onboard-spacer" />
          {current === "pursue" && nextBlocked && <span className="muted small">Pick at least one to go on.</span>}
          {shown && <button type="button" className="btn" onClick={skip}>Skip for this one</button>}
          {current === "review"
            ? <button className="btn primary" disabled={!ready}>Start studying</button>
            : <button className="btn primary" disabled={nextBlocked}>Continue</button>}
        </div>
      </form>
    </div>
  );
}

interface StepProps {
  plan: OnboardingPlan;
  update: (f: (p: OnboardingPlan) => OnboardingPlan) => void;
  heading: React.RefObject<HTMLHeadingElement | null>;
}

function StepHead({ heading, title, children }: { heading: StepProps["heading"]; title: string; children?: React.ReactNode }) {
  return (
    <>
      <h2 id="step-h" ref={heading} tabIndex={-1}>{title}</h2>
      {children && <p className="muted small">{children}</p>}
    </>
  );
}

function toggleIn(list: string[], id: string, on: boolean): string[] {
  return on ? (list.includes(id) ? list : [...list, id]) : list.filter((x) => x !== id);
}

function PursueStep({ plan, update, heading }: StepProps) {
  const { data } = useApp();
  const { vendors, platforms } = pursuitOptions(listPacks(data.customPacks));
  const itTraining = platforms.filter((p) => IT_TRAINING_PLATFORMS.includes(p));
  const coding = platforms.filter((p) => !IT_TRAINING_PLATFORMS.includes(p));
  const schools = [...degreeSchools(data.customDegrees), OTHER_SCHOOL];
  const box = (name: string) => (
    <label key={name} className="check-label">
      <input type="checkbox" checked={plan.pursuing.includes(name)} onChange={(e) => update((p) => ({ ...p, pursuing: toggleIn(p.pursuing, name, e.target.checked) }))} />
      <span>{name}</span>
    </label>
  );
  return (
    <>
      <StepHead heading={heading} title="What are you pursuing?">Pick every vendor, course platform or school you study with. Nothing starts until you choose it.</StepHead>
      <fieldset className="setup-group">
        <legend className="label">College degree</legend>
        {schools.map(box)}
        <p className="muted small">Another school: add your own degree from its course list on the next step.</p>
      </fieldset>
      {vendors.length > 0 && (
        <fieldset className="setup-group">
          <legend className="label">Certifications</legend>
          {vendors.map(box)}
        </fieldset>
      )}
      {coding.length > 0 && (
        <fieldset className="setup-group">
          <legend className="label">Coding courses</legend>
          {coding.map(box)}
        </fieldset>
      )}
      {itTraining.length > 0 && (
        <fieldset className="setup-group">
          <legend className="label">IT certification courses</legend>
          {itTraining.map(box)}
        </fieldset>
      )}
    </>
  );
}

function HeldStep({ plan, update, heading, certs }: StepProps & { certs: CertPack[] }) {
  const { today } = useApp();
  return (
    <>
      <StepHead heading={heading} title="Certs you already hold">Optional. Each one is a trophy on your profile. Dates are optional.</StepHead>
      {VENDORS.map((v) => {
        const list = certs.filter((p) => p.vendor === v);
        if (!list.length) return null;
        return (
          <fieldset key={v} className="setup-group">
            <legend className="label">{v}</legend>
            {list.map((p) => (
              <div key={p.id} className="row setup-cert">
                <label className="check-label">
                  <input type="checkbox" checked={p.id in plan.earned} onChange={(e) => update((pl) => {
                    const earned = { ...pl.earned };
                    if (e.target.checked) earned[p.id] = pl.earned[p.id] ?? "";
                    else delete earned[p.id];
                    return { ...pl, earned };
                  })} />
                  <span>{p.name}</span>
                </label>
                {!isBundledPack(p.id) && <span className="pill">Custom</span>}
                {p.id in plan.earned && (
                  <label className="check-label">
                    <span className="label">Earned on</span>
                    <DatePicker clearable min="1990-01-01" max={today} value={plan.earned[p.id]}
                      onChange={(day) => update((pl) => ({ ...pl, earned: { ...pl.earned, [p.id]: day } }))} />
                  </label>
                )}
              </div>
            ))}
          </fieldset>
        );
      })}
    </>
  );
}

function StudyingStep({ plan, update, heading, certs, packs }: StepProps & { certs: CertPack[]; packs: ReturnType<typeof listPacks> }) {
  const earnedList = Object.keys(plan.earned).map((packId) => ({ packId }));
  const suggested = new Set(suggestNext(earnedList, packs.filter(isCertPack)).filter((s) => s.shipped).map((s) => s.id));
  return (
    <>
      <StepHead heading={heading} title="Certs you're studying for now">
        Pick none, one or several. The first one you pick opens first. You can add more certs or switch later without losing progress.
      </StepHead>
      {VENDORS.map((v) => {
        const list = certs.filter((p) => p.vendor === v);
        if (!list.length) return null;
        return (
          <fieldset key={v} className="setup-group">
            <legend className="label">{v}</legend>
            {list.map((p) => {
              return (
                <div key={p.id} className="row setup-cert">
                  <label className="check-label">
                    <input type="checkbox" checked={plan.studying.includes(p.id)} onChange={(e) => update((pl) => ({ ...pl, studying: toggleIn(pl.studying, p.id, e.target.checked) }))} />
                    <span>{p.name} ({p.examCode} v{p.blueprintVersion})</span>
                    {!isBundledPack(p.id) && <span className="pill">Custom</span>}
                    {suggested.has(p.id) && <span className="pill">Suggested</span>}
                  </label>
                </div>
              );
            })}
          </fieldset>
        );
      })}
    </>
  );
}

/** Courses by platform, each section collapsed unless it holds a choice; every course is not started, completed or in progress. */
function CoursesStep({ plan, update, heading, courses }: StepProps & { courses: CoursePack[] }) {
  const groups = courseGroups(courses, plan);
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(groups.map((g) => [g.platform, g.completed + g.inProgress > 0 || !!g.path])));
  // The course marked last is where "mark earlier completed" is offered.
  const [marked, setMarked] = useState("");
  const row = (c: CoursePack, order?: number) => (
    <Select className="course-row" labelClassName="grow" fit value={courseState(plan, c.id)}
      label={<>{order !== undefined && <span className="num muted">{order}. </span>}{c.name}</>}
      onChange={(state) => {
        setMarked(c.id);
        update((p) => setCourseState(p, c.id, state));
      }}
      options={[
        { value: "not-started", label: "Not started" },
        { value: "completed", label: "Completed" },
        { value: "in-progress", label: "In progress" },
      ] satisfies { value: CourseState; label: string }[]} />
  );
  return (
    <>
      <StepHead heading={heading} title="Courses you're taking">
        Optional. Mark what you've completed and what's in progress; the next step asks which chapter you're on.
        Completed courses get every chapter ticked and their trophy (+{COURSE_TROPHY_XP} XP).
      </StepHead>
      {groups.map((g) => {
        const shown = !!open[g.platform];
        const ordered = g.path?.courses ?? [];
        // One offer at a time: on the course just marked, else on the furthest one marked.
        const offers = ordered.filter((c) => earlierToComplete(plan, ordered, c.id).length);
        const offer = offers.find((c) => c.id === marked) ?? offers[offers.length - 1];
        const earlier = offer ? earlierToComplete(plan, ordered, offer.id).length : 0;
        return (
          <CollapsibleGroup key={g.platform} id={groupId("courses", g.platform)} title={g.platform} open={shown}
            onToggle={() => setOpen({ ...open, [g.platform]: !shown })}
            meta={<>
              {g.courses.length} {g.courses.length === 1 ? "course" : "courses"}
              {g.completed > 0 && ` · ${g.completed} completed`}
              {g.inProgress > 0 && ` · ${g.inProgress} in progress`}
            </>}>
              <>
                {g.paths.length > 0 && (
                  <div className="form-row">
                    <Select label="Following a path?" value={g.path?.id ?? ""} onChange={(pathId) => update((p) => followPath(p, g.platform, pathId))}
                      options={[{ value: "", label: "No path" }, ...g.paths.map((p) => ({ value: p.id, label: `${p.name} (${p.courses.length} courses)` }))]} />
                  </div>
                )}
                {g.path && (
                  <ol className="course-list" aria-label={`${g.path.name} path`}>
                    {ordered.map((c, i) => (
                      <li key={c.id}>
                        {row(c, i + 1)}
                        {offer?.id === c.id && (
                          <button type="button" className="btn small" onClick={() => update((p) => completeEarlier(p, ordered, c.id))}>
                            Mark {earlier} earlier {earlier === 1 ? "course" : "courses"} completed
                          </button>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
                {g.paths.length > 0 && g.singles.length > 0 && <h4 className="label">Or single courses</h4>}
                <ul className="course-list">
                  {g.singles.map((c) => <li key={c.id}>{row(c)}</li>)}
                </ul>
              </>
          </CollapsibleGroup>
        );
      })}
    </>
  );
}

function ReviewStep({ plan, heading, packs, ready, degree }: Omit<StepProps, "update"> & { packs: ReturnType<typeof listPacks>; ready: boolean; degree?: DegreePack }) {
  const { earned, studying, courses, completed } = planChoices(packs, plan);
  const name = (id: string) => packs.find((p) => p.id === id)?.name ?? id;
  /** What the progress step holds for a cert or course, "" when skipped. */
  const entered = (id: string) => {
    const pack = packs.find((p) => p.id === id)!;
    if (isCoursePack(pack)) {
      const done = plannedTicks(pack, plan).size;
      return done ? `${done} of ${pack.subtopics.length} chapters done` : "";
    }
    const progress = plan.progress[id] ?? NO_PROGRESS;
    const rated = pack.subtopics.filter((s) => topicRating(progress, s) !== undefined).length;
    return [
      rated ? `${rated} of ${pack.subtopics.length} topics rated` : "",
      progress.score.trim() ? `practice exam ${progress.score.trim()}` : "",
      plan.examDates[id] ? `exam ${plan.examDates[id]}` : "",
    ].filter(Boolean).join(" · ");
  };
  const list = (ids: string[], none: string) => ids.length ? (
    <ul>{ids.map((id) => <li key={id}>{name(id)}{entered(id) && <span className="muted"> · {entered(id)}</span>}</li>)}</ul>
  ) : <span className="muted">{none}</span>;
  return (
    <>
      <StepHead heading={heading} title="Review and start" />
      {!ready && <p className="banner">Pick at least one cert, course in progress or degree. Go back to choose one.</p>}
      <dl className="onboard-review">
        <dt className="label">Degree</dt>
        <dd>{degree ? (() => {
          const states = plan.degree?.courses ?? {};
          const done = degree.courses.filter((c) => isDone(states[c.code]?.status));
          const cus = done.reduce((s, c) => s + c.cus, 0);
          return <>{degree.name} <span className="muted">· {done.length} courses done, {units(degree, cus)} of {degree.totalCUs}</span></>;
        })() : <span className="muted">No degree</span>}</dd>
        <dt className="label">Studying</dt>
        <dd>{list(studying.map((s) => s.packId), "No cert")}</dd>
        <dt className="label">Courses in progress</dt>
        <dd>{list(courses.map((c) => c.packId), "None")}</dd>
        <dt className="label">Courses completed</dt>
        <dd>{list(completed, "None")}</dd>
        <dt className="label">Certs held</dt>
        <dd>{earned.length ? (
          <ul>{earned.map((e) => <li key={e.packId}>{name(e.packId)}{e.on && <span className="muted"> · <span className="num">{e.on}</span></span>}</li>)}</ul>
        ) : <span className="muted">None</span>}</dd>
      </dl>
    </>
  );
}

/** Pick a degree program, then set the courses already passed, transferred or in progress. Nothing starts ticked. */
function DegreeStep({ plan, update, heading, degrees }: StepProps & { degrees: DegreePack[] }) {
  const { data, today } = useApp();
  const [adding, setAdding] = useState<"list" | "upload" | false>(false);
  const [query, setQuery] = useState("");
  const options = degreeOptions(plan, degrees);
  const groups = groupDegrees(options, query);
  const picked = chosenDegree(plan, degrees);
  const states = plan.degree?.courses ?? {};
  const done = picked ? picked.courses.filter((c) => isDone(states[c.code]?.status)) : [];
  const pick = (pack: DegreePack) => update((p) => ({
    ...p,
    // Courses already set keep their state when the new program has the same code.
    degree: { packId: pack.id, courses: Object.fromEntries(Object.entries(p.degree?.courses ?? {}).filter(([code]) => pack.courses.some((c) => c.code === code))) },
  }));
  const setCourse = (code: string, state: Parameters<Parameters<typeof CourseStatusField>[0]["onChange"]>[0]) => update((p) => {
    const { [code]: _old, ...rest } = p.degree?.courses ?? {};
    return { ...p, degree: { packId: p.degree!.packId, courses: state ? { ...rest, [code]: state } : rest } };
  });
  const setCert = (packId: string, on: string | undefined) => update((p) => {
    const { [packId]: _old, ...rest } = p.degreeCerts ?? {};
    return { ...p, degreeCerts: on === undefined ? rest : { ...rest, [packId]: on } };
  });
  const terms = picked ? [...new Set(picked.courses.map((c) => c.term ?? 0))] : [];
  const added = (pack: DegreePack) => update((p) => ({
    ...p, pursuing: p.pursuing.includes(pack.school) ? p.pursuing : [...p.pursuing, pack.school], degree: { packId: pack.id, courses: {} },
  }));
  const certName = (id: string) => listPacks(data.customPacks).find((p) => p.id === id)?.name ?? id;
  return (
    <>
      <StepHead heading={heading} title="Your degree program">
        Pick your program, then set every course you already passed or transferred in. Nothing is set until you choose it.
      </StepHead>
      {options.length > 6 && (
        <div className="form-row">
          <label>
            <span className="label">Find a program</span>
            <input type="search" value={query} placeholder="e.g. cloud, BSIT" onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>
      )}
      {groups.map((g) => (
        <fieldset key={`${g.school}|${g.level}`} className="setup-group">
          <legend className="label">{schoolLabel(g.school)} · {g.level}</legend>
          {g.programs.map((d) => (
            <label key={d.id} className="check-label">
              <input type="radio" name="degree" checked={plan.degree?.packId === d.id} onChange={() => pick(d)} />
              <span>{d.name} <span className="muted small">· {d.programCode} · {units(d, d.totalCUs)}</span></span>
              {!isBundledPack(d.id) && d.officialUrl === "" && <span className="pill">Custom</span>}
            </label>
          ))}
        </fieldset>
      ))}
      {options.length > 0 && !groups.length && <p className="muted">No program matches "{query.trim()}". Clear the search to see every program.</p>}
      {!options.length && <p className="muted">No program yet. Add your degree from its course list.</p>}
      <div className="row">
        <button type="button" className="btn small" onClick={() => setAdding("upload")}>Upload your degree plan</button>
        <button type="button" className="btn small" onClick={() => setAdding("list")}>Add a custom degree</button>
      </div>
      <p className="muted small">Another school? Upload its degree plan (PDF, Word, Excel, CSV, text or a photo) and check the courses before they're added.</p>
      {picked && (
        <>
          <h3>Courses done so far</h3>
          <p className="muted small">
            <span className="num">{done.length}</span> courses done · <span className="num">{done.reduce((s, c) => s + c.cus, 0)}</span> of {units(picked, picked.totalCUs)}.
            Grouped by the guide's standard-path term.
          </p>
          <div className="degree-courses table-wrap">
            <table className="degree-table">
              <thead><tr><th scope="col">Code</th><th scope="col">Course</th><th scope="col">CUs</th><th scope="col">Status</th></tr></thead>
              {terms.map((term) => (
                <tbody key={term}>
                  <tr><th scope="colgroup" colSpan={4} className="degree-group">{term ? `Standard path term ${term}` : "Courses"}</th></tr>
                  {picked.courses.filter((c) => (c.term ?? 0) === term).map((c) => {
                    const st = states[c.code];
                    const offers = st?.status === "passed" ? (c.cert?.packIds ?? []).filter((id) => !data.profile.earned.some((e) => e.packId === id)) : [];
                    return (
                      <tr key={c.code}>
                        <td className="num">{c.code}</td>
                        <th scope="row">
                          {c.title}
                          {offers.map((id) => (
                            <label key={id} className="check-label small">
                              <input type="checkbox" checked={id in (plan.degreeCerts ?? {})} onChange={(e) => setCert(id, e.target.checked ? st?.on ?? "" : undefined)} />
                              <span>I also earned {certName(id)}</span>
                            </label>
                          ))}
                        </th>
                        <td className="num">{c.cus}</td>
                        <td><CourseStatusField course={c} value={st} today={today} onChange={(s) => setCourse(c.code, s)} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </div>
        </>
      )}
      {adding === "list" && <CustomDegreeDialog onClose={() => setAdding(false)} onSaved={added} />}
      {adding === "upload" && <DegreePlanImport onClose={() => setAdding(false)} onSaved={added} />}
    </>
  );
}

/** What the courses done so far are worth in the school's other programs, side by side. */
function CompareStep({ plan, heading, degrees }: Omit<StepProps, "update"> & { degrees: DegreePack[] }) {
  const picked = chosenDegree(plan, degrees)!;
  const track: DegreeTrack = { id: "plan", packId: picked.id, courses: plan.degree?.courses ?? {}, terms: [] };
  return (
    <>
      <StepHead heading={heading} title="Thinking of changing programs?">
        What your courses in {picked.name} are worth in the school's other programs. Optional: you can switch later on Profile, and
        passed courses that carry over stay passed.
      </StepHead>
      <DegreeCompare from={picked} track={track} targets={compareOptions(plan, degrees)} />
    </>
  );
}
