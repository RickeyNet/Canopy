import { useEffect, useRef, useState } from "react";
import { newlyUnlocked, type Achievement } from "../../core/achievements";
import { celebrate } from "../fireworks";
import { useApp } from "../state";
import { AchievementIcon } from "./AchievementIcon";
import { ConfirmDialog } from "./ConfirmDialog";

/**
 * Announces achievements unlocked while the app is open, front and center: one at a time, each with its creature and
 * its own fireworks. What was already unlocked at launch stays quiet.
 */
export function AchievementUnlocked() {
  const { achievements, data } = useApp();
  const seen = useRef<Set<string> | null>(null);
  const [queue, setQueue] = useState<Achievement[]>([]);

  useEffect(() => {
    if (!seen.current) {
      seen.current = new Set(achievements.filter((a) => a.unlocked).map((a) => a.id));
      return;
    }
    // Once per session: undoing and redoing the thing that unlocked it doesn't announce it again.
    const fresh = newlyUnlocked(achievements, seen.current);
    if (!fresh.length) return;
    for (const a of fresh) seen.current.add(a.id);
    setQueue((q) => [...q, ...fresh]);
  }, [achievements]);

  const shown = queue[0];
  const celebrateOn = data.settings.celebrate;
  useEffect(() => {
    if (shown && celebrateOn) celebrate("achievement");
  }, [shown, celebrateOn]);

  if (!shown) return null;
  const next = () => setQueue((q) => q.slice(1));
  const left = queue.length - 1;
  return (
    <ConfirmDialog title="Achievement unlocked" onCancel={next}>
      <div className="ach-unlocked">
        <AchievementIcon key={shown.id} id={shown.id} unlocked size={128} />
        <strong className="ach-name">{shown.name}</strong>
        <p className="muted">{shown.description}</p>
        <button className="btn primary" onClick={next}>{left ? `Next (${left} more)` : "Nice!"}</button>
      </div>
    </ConfirmDialog>
  );
}
