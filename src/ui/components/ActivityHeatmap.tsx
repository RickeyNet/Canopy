import { useEffect, useRef, useState } from "react";
import {
  ACTIVITY_MODES, HEAT_STEPS, dailyMinutes, heatLevel, heatWeeks, minutesFor, type ActivityMode, type DayMinutes,
} from "../../core/activity";
import { addDays } from "../../core/dates";
import type { Day } from "../../core/types";
import { useApp } from "../state";

const MODE_NAMES: Record<ActivityMode, string> = { study: "Study", work: "Work", all: "All" };
/** Room for the weekday names left of the grid and the month names above it. */
const LEFT = 32;
const TOP = 18;
const GAP = 2;

const date = (day: Day) => new Date(`${day}T12:00:00`);
const format = (day: Day, o: Intl.DateTimeFormatOptions) => date(day).toLocaleDateString([], o);

/** "Dec 3: 75 min study". The year is added outside the current one, since the grid reaches into last year. */
function dayLabel(day: Day, m: DayMinutes | undefined, mode: ActivityMode, today: Day): string {
  const when = format(day, { month: "short", day: "numeric", ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }) });
  const total = minutesFor(m, mode);
  return mode === "all"
    ? `${when}: ${total} min total (${m?.study ?? 0} study, ${m?.work ?? 0} work)`
    : `${when}: ${total} min ${mode}`;
}

const stepLabel = (i: number) =>
  i === 0 ? "0" : i === HEAT_STEPS.length ? `${HEAT_STEPS[i - 1]}+` : `${HEAT_STEPS[i - 1]}–${HEAT_STEPS[i] - 1}`;

/**
 * A year of daily minutes, a column per week. The grid is one tab stop: up and down move by a day, left and
 * right by a week, Home and End go to the first day and today.
 */
export function ActivityHeatmap() {
  const { data, today, streak } = useApp();
  const [mode, setMode] = useState<ActivityMode>("study");
  const [width, setWidth] = useState(0);
  const [focused, setFocused] = useState<Day | null>(null);
  const [hovered, setHovered] = useState<Day | null>(null);
  const [tabAt, setTabAt] = useState<Day | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const cells = useRef(new Map<Day, SVGRectElement>());

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const minutes = dailyMinutes(data);
  const weeks = heatWeeks(today);
  const first = weeks[0][0];
  const stop = tabAt !== null && tabAt >= first && tabAt <= today ? tabAt : today;
  // Cells grow with the card; in a window too narrow for the smallest ones the grid scrolls.
  const pitch = Math.max(10, Math.min(18, Math.floor((width - LEFT) / weeks.length)));
  const size = pitch - GAP;
  const gridWidth = LEFT + weeks.length * pitch;
  const height = TOP + 7 * pitch;
  const label = (day: Day) => dayLabel(day, minutes.get(day), mode, today);
  const active = weeks.flat().filter((d) => minutesFor(minutes.get(d), mode) > 0).reverse();
  const total = active.reduce((s, d) => s + minutesFor(minutes.get(d), mode), 0);
  const shown = hovered ?? focused;

  // A month's name sits over its first week, unless the next month starts too close to fit it.
  const starts = weeks.flatMap((w, i) => (i === 0 || w[0].slice(0, 7) !== weeks[i - 1][0].slice(0, 7) ? [i] : []));
  const months = starts.filter((i, n) => n === starts.length - 1 || (starts[n + 1] - i) * pitch >= 28);

  function onKey(e: React.KeyboardEvent, day: Day) {
    const next = {
      ArrowUp: addDays(day, -1), ArrowDown: addDays(day, 1), ArrowLeft: addDays(day, -7), ArrowRight: addDays(day, 7),
      Home: first, End: today,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    cells.current.get(next)?.focus();
  }

  return (
    <section className="card">
      <h2>Activity</h2>
      <fieldset className="heat-modes">
        <legend>Show minutes of</legend>
        {ACTIVITY_MODES.map((m) => (
          <label key={m} className="check-label">
            <input type="radio" name="heat-mode" checked={mode === m} onChange={() => setMode(m)} />
            {MODE_NAMES[m]}
          </label>
        ))}
      </fieldset>
      <div className="heat-layout">
        <div className="heat-main">
          <div className="heat-scroll" ref={box}>
            {width > 0 && (
              <svg width={gridWidth} height={height} role="group" onPointerLeave={() => setHovered(null)}
                aria-label={`${MODE_NAMES[mode]} minutes per day over the last year. Use arrow keys to move between days.`}>
                {months.map((i) => (
                  <text key={i} aria-hidden="true" x={Math.min(LEFT + i * pitch, gridWidth - 28)} y={12}>
                    {format(weeks[i][0], { month: "short" })}
                  </text>
                ))}
                {[1, 3, 5].map((row) => (
                  <text key={row} aria-hidden="true" x={0} y={TOP + row * pitch + size / 2 + 4}>
                    {format(weeks[0][row], { weekday: "short" })}
                  </text>
                ))}
                {weeks.map((week, w) => week.map((day, row) => (
                  <rect key={day} className={`heat-cell heat-${heatLevel(minutesFor(minutes.get(day), mode))}`}
                    x={LEFT + w * pitch + 1} y={TOP + row * pitch + 1} width={size} height={size} rx={2}
                    ref={(el) => { if (el) cells.current.set(day, el); else cells.current.delete(day); }}
                    tabIndex={day === stop ? 0 : -1} role="img" aria-label={label(day)}
                    onFocus={() => { setTabAt(day); setFocused(day); setHovered(null); }} onBlur={() => setFocused(null)}
                    onPointerEnter={() => setHovered(day)} onKeyDown={(e) => onKey(e, day)} />
                )))}
              </svg>
            )}
          </div>
          <p className="heat-readout small" aria-hidden="true">
            {shown && shown <= today
              ? <span className="num">{label(shown)}</span>
              : <span className="muted">{total} min on {active.length} {active.length === 1 ? "day" : "days"} in the last year</span>}
          </p>
          <ul className="heat-legend small muted" aria-label="Legend, minutes per day">
            <li>Minutes a day:</li>
            {[0, ...HEAT_STEPS].map((_, i) => (
              <li key={i}>
                <svg width={12} height={12} aria-hidden="true"><rect className={`heat-cell heat-${i}`} x={1} y={1} width={10} height={10} rx={2} /></svg>
                <span className="num">{stepLabel(i)}</span>
              </li>
            ))}
          </ul>
        </div>
        <dl className="heat-streaks">
          <div><dt className="label">Current study streak</dt><dd className="big">{streak.current} <small>{streak.current === 1 ? "day" : "days"}</small></dd></div>
          <div><dt className="label">Longest study streak</dt><dd className="big">{streak.best} <small>{streak.best === 1 ? "day" : "days"}</small></dd></div>
        </dl>
      </div>
      {active.length > 0 && (
        <details className="score-table">
          <summary>Show days as a table</summary>
          <div className="table-wrap heat-table">
            <table>
              <thead><tr><th>Date</th><th>Study min</th><th>Work min</th></tr></thead>
              <tbody>
                {active.map((d) => <tr key={d}><td>{d}</td><td>{minutes.get(d)!.study}</td><td>{minutes.get(d)!.work}</td></tr>)}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}
