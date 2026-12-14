import type { Lesson } from "../../core/types";

/**
 * A chapter's lessons to tick, with the step reached in the lesson in progress (`current`; only lessons of more than
 * one step ask for it). Used by onboarding's progress step and a course's Blueprint.
 */
export function LessonList({ lessons, done, onTick, current, step, onStep }: {
  lessons: Lesson[];
  done: (id: string) => boolean;
  onTick: (id: string, done: boolean) => void;
  current?: Lesson;
  step: number;
  onStep: (lessonId: string, step: number) => void;
}) {
  return (
    <ul className={lessons.some((l) => l.kind.length > 9) ? "subs lessons long-kinds" : "subs lessons"}>
      {lessons.map((l) => (
        <li key={l.id}>
          <label className="check-label grow">
            <input type="checkbox" checked={done(l.id)} onChange={(e) => onTick(l.id, e.target.checked)} />
            <span className="mono muted lesson-kind">{l.kind}</span>
            <span>{l.title}</span>
          </label>
          {l.id === current?.id && l.steps > 1 && (
            <label className="lesson-step">
              <span className="label">Step</span>
              <input type="number" inputMode="numeric" min={1} max={l.steps} value={step || ""} aria-label={`Step reached in ${l.title}`}
                onChange={(e) => onStep(l.id, e.target.value === "" ? 0 : Number(e.target.value))} />
              <span className="muted small">of <span className="num">{l.steps}</span></span>
            </label>
          )}
        </li>
      ))}
    </ul>
  );
}
