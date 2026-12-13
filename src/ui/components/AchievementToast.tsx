import { useEffect, useRef, useState } from "react";
import { newlyUnlocked, type Achievement } from "../../core/achievements";
import { useApp } from "../state";

const SHOW_MS = 8000;

/** Announces achievements unlocked while the app is open. What was already unlocked at launch stays quiet. */
export function AchievementToast() {
  const { achievements } = useApp();
  const seen = useRef<Set<string> | null>(null);
  const [shown, setShown] = useState<Achievement[]>([]);

  useEffect(() => {
    if (!seen.current) {
      seen.current = new Set(achievements.filter((a) => a.unlocked).map((a) => a.id));
      return;
    }
    // Once per session: undoing and redoing the thing that unlocked it doesn't announce it again.
    const fresh = newlyUnlocked(achievements, seen.current);
    if (!fresh.length) return;
    for (const a of fresh) seen.current.add(a.id);
    setShown((s) => [...s, ...fresh]);
  }, [achievements]);

  useEffect(() => {
    if (!shown.length) return;
    const id = window.setTimeout(() => setShown([]), SHOW_MS);
    return () => window.clearTimeout(id);
  }, [shown]);

  // The live region stays mounted so screen readers hear what is added to it.
  return (
    <div className="toast-region" role="status">
      {shown.length > 0 && (
        <div className="toast">
          <div className="grow">
            <div className="label">{shown.length === 1 ? "Achievement unlocked" : `${shown.length} achievements unlocked`}</div>
            <strong>{shown.map((a) => a.name).join(", ")}</strong>
          </div>
          <button className="btn small" onClick={() => setShown([])}>Dismiss</button>
        </div>
      )}
    </div>
  );
}
