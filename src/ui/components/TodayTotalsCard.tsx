import { todayTotals } from "../../core/focus";
import { EXERCISES } from "../../core/types";
import { useApp } from "../state";

/** Today's focus minutes, reps and water, on the Today and Focus screens. */
export function TodayTotalsCard({ title }: { title: string }) {
  const { data, today } = useApp();
  const totals = todayTotals(data, today);
  return (
    <section className="card">
      <h2>{title}</h2>
      <div className="grid stats focus-totals">
        <div><span className="label">Study focus</span><span className="num">{totals.studyMin} min</span></div>
        <div><span className="label">Work focus</span><span className="num">{totals.workMin} min</span></div>
        {EXERCISES.map((e) => (
          <div key={e}><span className="label">{e[0].toUpperCase() + e.slice(1)}</span><span className="num">{totals.reps[e]}</span></div>
        ))}
        <div><span className="label">Water</span><span className="num">{totals.water} {totals.water === 1 ? "glass" : "glasses"}</span></div>
      </div>
    </section>
  );
}
