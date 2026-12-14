import { useState } from "react";
import { listPacks } from "../../core/packs";
import { isCertPack } from "../../core/types";
import { Select } from "../components/Select";
import { useApp } from "../state";

/** Shown while there's no active goal. Placeholder: CP-08 replaces it with the full first-run setup. */
export function GoalPlaceholder() {
  const { dispatch } = useApp();
  const packs = listPacks().filter(isCertPack);
  const [packId, setPackId] = useState(packs[0]?.id ?? "");

  return (
    <div className="page">
      <header className="page-head">
        <h1>Set up your goal</h1>
        <p className="muted">Pick the cert you're studying for. Today, the blueprint, quests and the coach follow it.</p>
      </header>
      <section className="card">
        <form className="form-row" onSubmit={(e) => { e.preventDefault(); if (packId) dispatch({ t: "setActiveGoal", packId }); }}>
          <Select label="Your goal" value={packId} onChange={setPackId} autoFocus
            options={packs.map((p) => ({ value: p.id, label: `${p.name} (${p.examCode} v${p.blueprintVersion})` }))} />
          <button className="btn primary" disabled={!packId}>Start studying</button>
        </form>
      </section>
    </div>
  );
}
