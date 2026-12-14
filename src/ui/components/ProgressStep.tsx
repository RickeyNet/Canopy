import { useState } from "react";
import {
  NO_PROGRESS, currentChapter, domainRating, doneUpTo, planLessons, plannedTicks, rateDomain, scoreProblem, setCurrentChapter,
  setPlanLessonStep, tickPlanLesson, topicRating, type CertProgress, type OnboardingPlan,
} from "../../core/onboarding";
import { isCoursePack, type CertPack, type Confidence, type CoursePack, type Pack } from "../../core/types";
import { useApp } from "../state";
import { Combobox } from "./Combobox";
import { Select } from "./Select";
import { topicOptions } from "./TopicOptions";
import { DatePicker } from "./DatePicker";
import { LessonList } from "./LessonList";

type Update = (f: (p: OnboardingPlan) => OnboardingPlan) => void;

/** Onboarding's progress step for one picked cert or course. Nothing is filled in until the user does it. */
export function ProgressStep({ pack, plan, update }: { pack: Pack; plan: OnboardingPlan; update: Update }) {
  return isCoursePack(pack) ? <CourseFields pack={pack} plan={plan} update={update} /> : <CertFields pack={pack} plan={plan} update={update} />;
}

function Rating({ label, value, onPick }: { label: string; value: Confidence | undefined; onPick: (v: Confidence) => void }) {
  return (
    <span className="conf" role="radiogroup" aria-label={label}>
      {([0, 1, 2, 3, 4, 5] as Confidence[]).map((v) => (
        <button type="button" key={v} role="radio" aria-checked={value === v} className={value === v ? "on" : ""} onClick={() => onPick(v)}>{v}</button>
      ))}
    </span>
  );
}

function CertFields({ pack, plan, update }: { pack: CertPack; plan: OnboardingPlan; update: Update }) {
  const { today } = useApp();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const progress = plan.progress[pack.id] ?? NO_PROGRESS;
  const change = (f: (c: CertProgress) => CertProgress) =>
    update((p) => ({ ...p, progress: { ...p.progress, [pack.id]: f(p.progress[pack.id] ?? NO_PROGRESS) } }));
  const problem = scoreProblem(pack, progress, today);
  const sources = (pack.suggestedSources ?? []).filter((s) => s.kind === "practice-exam");
  return (
    <>
      <fieldset className="setup-group">
        <legend className="label">How well do you know each domain? 0 is new to you, 5 is exam ready</legend>
        <ul className="subs progress-list">
          {pack.domains.map((d) => {
            const subs = pack.subtopics.filter((s) => s.domainId === d.id);
            const value = domainRating(pack, progress, d.id);
            const mixed = value === undefined && subs.some((s) => topicRating(progress, s) !== undefined);
            return (
              <li key={d.id}>
                <div className="row">
                  <span className="grow"><b className="mono">{d.id}.0</b> {d.name}</span>
                  {mixed && <span className="muted small">Mixed</span>}
                  <Rating label={`Rating for every topic in ${d.name}`} value={value} onPick={(v) => change((c) => rateDomain(pack, c, d.id, v))} />
                  <button type="button" className="btn small" aria-expanded={!!open[d.id]} aria-label={`${open[d.id] ? "Collapse" : "Expand"} topics of ${d.name}`}
                    onClick={() => setOpen({ ...open, [d.id]: !open[d.id] })}>{open[d.id] ? "Collapse" : "Expand"}</button>
                </div>
                {open[d.id] && (
                  <ul className="subs">
                    {subs.map((s) => (
                      <li key={s.id}>
                        <span className="mono id">{s.id}</span>
                        <span className="grow">{s.text}</span>
                        <Rating label={`Rating for ${s.id}`} value={topicRating(progress, s)} onPick={(v) => change((c) => ({ ...c, topics: { ...c.topics, [s.id]: v } }))} />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </fieldset>

      <fieldset className="setup-group">
        <legend className="label">Latest practice exam (optional)</legend>
        <div className="form-row">
          <label>
            <span className="label">Score (of {pack.scoreScale})</span>
            <input inputMode="numeric" value={progress.score} aria-invalid={!!problem && !!progress.score} onChange={(e) => change((c) => ({ ...c, score: e.target.value }))} />
          </label>
          <label>
            <span className="label">Source</span>
            <Combobox listLabel="Practice exam sources" options={sources.map((s) => s.name)} value={progress.source}
              onChange={(source) => change((c) => ({ ...c, source }))} />
          </label>
          <label>
            <span className="label">Taken on</span>
            <DatePicker clearable min="1990-01-01" max={today} value={progress.scoreDate} onChange={(scoreDate) => change((c) => ({ ...c, scoreDate }))} />
          </label>
        </div>
        {problem && <span className="field-err" role="status">{problem}</span>}
      </fieldset>

      <div className="form-row progress-exam">
        <label>
          <span className="label">Exam date (optional)</span>
          <DatePicker clearable min={today} value={plan.examDates[pack.id] ?? ""}
            onChange={(day) => update((p) => ({ ...p, examDates: { ...p.examDates, [pack.id]: day } }))} />
        </label>
      </div>
    </>
  );
}

function CourseFields({ pack, plan, update }: { pack: CoursePack; plan: OnboardingPlan; update: Update }) {
  const [open, setOpen] = useState(false);
  const ticks = plannedTicks(pack, plan);
  const own = plan.ticked[pack.id] ?? [];
  const upToAt = pack.subtopics.findIndex((s) => s.id === doneUpTo(pack, plan));
  const lessons = planLessons(pack, plan);
  const tick = (id: string, on: boolean) =>
    update((p) => {
      const list = (p.ticked[pack.id] ?? []).filter((x) => x !== id);
      return { ...p, ticked: { ...p.ticked, [pack.id]: on ? [...list, id] : list } };
    });
  return (
    <>
      <p className="muted small">Earlier chapters count as done; the one you're on stays open. Or tick chapters one by one. Ticked chapters pay no XP.</p>
      <div className="form-row">
        <Select label="Which chapter are you on?" value={currentChapter(pack, plan)}
          onChange={(id) => update((p) => setCurrentChapter(p, pack.id, id))}
          options={[{ value: "", label: "Not started yet" }, ...topicOptions(pack)]} />
      </div>
      {lessons && (
        <fieldset className="setup-group">
          <legend className="label">Lessons of {lessons.chapter.text} you've finished</legend>
          <p className="muted small">
            <span className="num">{lessons.ticked.size}</span> of <span className="num">{lessons.lessons.length}</span> ticked.
            {lessons.current && lessons.current.steps > 1 ? ` Say which step of ${lessons.current.title} you're on.` : ""}
          </p>
          <LessonList lessons={lessons.lessons} done={(id) => lessons.ticked.has(id)}
            onTick={(id, on) => update((p) => tickPlanLesson(p, pack.id, id, on))}
            current={lessons.current} step={lessons.step}
            onStep={(id, n) => update((p) => setPlanLessonStep(p, pack.id, id, n))} />
        </fieldset>
      )}
      <div className="row">
        <button type="button" className="btn small" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide chapters" : "Tick chapters one by one"}</button>
        <span className="muted small"><span className="num">{ticks.size}</span> of <span className="num">{pack.subtopics.length}</span> ticked</span>
      </div>
      {open && (
        <ul className="subs progress-list">
          {pack.subtopics.map((s, i) => (
            <li key={s.id}>
              <label className="check-label grow">
                {/* The chapter you're on covers the earlier ones: change it to untick them. */}
                <input type="checkbox" checked={ticks.has(s.id)} disabled={i <= upToAt && !own.includes(s.id)} onChange={(e) => tick(s.id, e.target.checked)} />
                <span>{s.text}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
