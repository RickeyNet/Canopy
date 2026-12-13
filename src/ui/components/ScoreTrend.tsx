import { useEffect, useRef, useState } from "react";
import { localDay } from "../../core/dates";
import { examChart, lineRuns, scoreTrend } from "../../core/sources";
import type { Source } from "../../core/types";
import { useCertGoal } from "../state";

type Attempt = { day: string; label: string };

const shortDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString([], { month: "short", day: "numeric" });

interface ChartProps {
  title: string;
  attempts: Attempt[];
  values: (number | null)[];
  max: number;
  /** "%" for domain scores, "" for the overall score. */
  unit: string;
  passing?: number;
  small?: boolean;
}

/**
 * One series as an SVG line, drawn at the card's real width so text stays 12px. The chart is one tab stop:
 * arrow keys, Home and End move between points. Hover and focus show the same readout.
 */
function LineChart({ title, attempts, values, max, unit, passing, small }: ChartProps) {
  const box = useRef<HTMLDivElement>(null);
  const points = useRef(new Map<number, SVGCircleElement>());
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const [tabAt, setTabAt] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const scored = values.flatMap((v, i) => (v === null ? [] : [i]));
  const stop = tabAt !== null && values[tabAt] != null ? tabAt : scored[scored.length - 1];
  const height = small ? 120 : 220;
  const pad = { left: 40, right: !small && passing !== undefined ? 96 : 12, top: 20, bottom: 24 };
  const plotW = Math.max(0, width - pad.left - pad.right);
  const plotH = height - pad.top - pad.bottom;
  const inset = 8;
  const step = attempts.length > 1 ? (plotW - inset * 2) / (attempts.length - 1) : 0;
  const x = (i: number) => pad.left + (attempts.length > 1 ? inset + i * step : plotW / 2);
  const y = (v: number) => pad.top + plotH * (1 - Math.max(0, Math.min(max, v)) / max);
  const intervals = small ? 2 : max % 300 === 0 ? 3 : 4;
  const ticks = Array.from({ length: intervals + 1 }, (_, i) => Math.round((max * i) / intervals));
  // Every date when they fit side by side, else the first and last.
  const dated = attempts.map((_, i) => i).filter((i) => (!small && step >= 56) || i === 0 || i === attempts.length - 1);
  const last = scored[scored.length - 1];

  const value = (i: number) => (unit ? `${values[i]}${unit}` : `${values[i]} of ${max}`);
  const describe = (i: number) =>
    `${title}, attempt ${i + 1} of ${attempts.length}, ${attempts[i].day}${attempts[i].label ? `, exam ${attempts[i].label}` : ""}: ` +
    `${value(i)}${passing !== undefined ? `, passing ${passing}` : ""}`;

  function onKey(e: React.KeyboardEvent, i: number) {
    const at = scored.indexOf(i);
    const next = { ArrowLeft: scored[at - 1], ArrowRight: scored[at + 1], Home: scored[0], End: last }[e.key];
    if (e.key === "Escape") setActive(null);
    if (next === undefined) return;
    e.preventDefault();
    points.current.get(next)?.focus();
  }

  /** The pointer only has to be nearest to a point, not on it. */
  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    const near = scored.reduce<number | null>((a, i) => (a === null || Math.abs(x(i) - px) < Math.abs(x(a) - px) ? i : a), null);
    setActive(near);
  }

  /** Leaving with the pointer (or scrolling under it) keeps the focused point's readout. */
  const onLeave = () => setActive([...points.current].find(([, el]) => el === document.activeElement)?.[0] ?? null);

  const shown = active !== null && values[active] != null ? active : null;

  return (
    <div className="chart" ref={box}>
      {/* The height is held before the width is measured, and an SVG still at its old width is clipped: otherwise
          the page's vertical scrollbar arriving late leaves a stray horizontal one behind. */}
      <div className="chart-plot" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="group" aria-label={`${title} by attempt. Use arrow keys to move between points.`}
          onPointerMove={onMove} onPointerLeave={onLeave}>
          {ticks.map((t) => (
            <g key={t} aria-hidden="true">
              <line className="chart-grid" x1={pad.left} x2={pad.left + plotW} y1={y(t)} y2={y(t)} />
              <text x={pad.left - 8} y={y(t) + 4} textAnchor="end">{t}{unit}</text>
            </g>
          ))}
          {dated.map((i) => (
            <text key={i} aria-hidden="true" x={x(i)} y={height - 6}
              textAnchor={attempts.length === 1 ? "middle" : i === 0 ? "start" : i === attempts.length - 1 ? "end" : "middle"}>
              {shortDay(attempts[i].day)}
            </text>
          ))}
          {passing !== undefined && (
            <g aria-hidden="true">
              <line className="chart-passing" x1={pad.left} x2={pad.left + plotW} y1={y(passing)} y2={y(passing)} />
              {!small && <text x={pad.left + plotW + 8} y={y(passing) + 4}>Passing {passing}</text>}
            </g>
          )}
          {shown !== null && <line className="chart-cross" x1={x(shown)} x2={x(shown)} y1={pad.top} y2={pad.top + plotH} />}
          {lineRuns(values).filter((r) => r.length > 1).map((r) => (
            <polyline key={r[0]} className="chart-line" points={r.map((i) => `${x(i)},${y(values[i]!)}`).join(" ")} />
          ))}
          {scored.map((i) => (
            <circle key={i} className="chart-point" cx={x(i)} cy={y(values[i]!)} r={shown === i ? 6 : 4}
              ref={(el) => { if (el) points.current.set(i, el); else points.current.delete(i); }}
              tabIndex={i === stop ? 0 : -1} role="img" aria-label={describe(i)}
              onFocus={() => { setTabAt(i); setActive(i); }} onBlur={() => setActive(null)} onKeyDown={(e) => onKey(e, i)} />
          ))}
          {!small && last !== undefined && shown === null && (
            <text className="chart-value" aria-hidden="true" x={x(last) + (attempts.length > 1 ? 4 : 0)}
              y={y(values[last]!) - 10} textAnchor={attempts.length > 1 ? "end" : "middle"}>{values[last]}{unit}</text>
          )}
        </svg>
      )}
      </div>
      {shown !== null && (
        <div className="chart-tip" aria-hidden="true" style={x(shown) > width / 2 ? { right: width - x(shown) + 8 } : { left: x(shown) + 8 }}>
          <b className="num">{value(shown)}</b>
          <span className="muted">{shortDay(attempts[shown].day)}{attempts[shown].label && ` · exam ${attempts[shown].label}`}</span>
          {passing !== undefined && <span className="muted">passing {passing}</span>}
        </div>
      )}
    </div>
  );
}

/** Overall and per-domain practice-exam scores for one source, with its empty and one-attempt states. */
export function ScoreTrend({ source }: { source: Source }) {
  const { data, pack, openLog } = useCertGoal();
  const c = examChart(scoreTrend(data, source.id), pack);

  if (!c.attempts.length) {
    return (
      <div className="empty">
        <p className="muted">No attempts yet. Log a practice exam to start the trend.</p>
        <button className="btn" onClick={() => openLog({ trackId: source.trackId, type: "practice-exam", sourceId: source.id })}>Log practice exam</button>
      </div>
    );
  }

  const hasDomains = c.domains.some((d) => d.values.some((v) => v !== null));
  return (
    <div className="trend">
      {c.attempts.length === 1 && <p className="muted small">One attempt so far. Log another to see a trend.</p>}
      <h3>Overall score (of {c.max})</h3>
      {c.overall.some((v) => v !== null)
        ? <LineChart title={`${source.name} overall score`} attempts={c.attempts} values={c.overall} max={c.max} unit="" passing={c.passing} />
        : <p className="muted small">No overall scores logged yet.</p>}
      <h3>Score by domain</h3>
      {hasDomains ? (
        <div className="multiples">
          {c.domains.map((d) => {
            const latest = [...d.values].reverse().find((v) => v !== null);
            return (
              <figure key={d.id}>
                <figcaption className="small">
                  <span>{d.id}.0 {d.name}</span>
                  <span className="muted num">{latest === undefined ? "No scores" : `latest ${latest}%`}</span>
                </figcaption>
                {latest !== undefined && <LineChart title={`${source.name} domain ${d.id}.0 ${d.name}`} attempts={c.attempts} values={d.values} max={100} unit="%" small />}
              </figure>
            );
          })}
        </div>
      ) : <p className="muted small">No per-domain scores logged yet.</p>}
    </div>
  );
}

/** The same numbers as the charts, as a table. */
export function ScoreTable({ source }: { source: Source }) {
  const { data, pack } = useCertGoal();
  const trend = scoreTrend(data, source.id);
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr><th>Date</th><th>Exam</th><th>Score</th>{pack.domains.map((d) => <th key={d.id} title={d.name}>{d.id}.0</th>)}</tr>
        </thead>
        <tbody>
          {trend.map((t, i) => (
            <tr key={i}>
              <td>{localDay(t.at)}</td><td>{t.examLabel ?? ""}</td><td>{t.score ?? ""}</td>
              {pack.domains.map((d) => {
                const v = t.domainScores?.[d.id];
                return <td key={d.id} className={v === undefined ? "" : v < 70 ? "low" : v >= 85 ? "high" : ""}>{v ?? ""}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {pack.passingScore !== undefined && <p className="muted small">Passing score: {pack.passingScore} of {pack.scoreScale}.</p>}
    </div>
  );
}
