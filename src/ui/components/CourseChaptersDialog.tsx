/** A course's chapter list, opened from the skill tree, with Today's Mark chapter done and Undo. */
import { useEffect, useRef } from "react";
import { courseProgress, nextChapter } from "../../core/courses";
import type { CertTrack, CoursePack } from "../../core/types";
import { COURSE_TROPHY_XP } from "../../core/xp";
import { useApp } from "../state";
import { useCelebrate } from "../useCelebrate";
import { ConfirmDialog } from "./ConfirmDialog";

export function CourseChaptersDialog({ pack, track, chapterId, onClose }: {
  pack: CoursePack; track: CertTrack;
  /** The chapter to start on; without one, the next chapter. */
  chapterId?: string;
  onClose: () => void;
}) {
  const { today } = useApp();
  const run = useCelebrate();
  const ticked = track.chaptersDone ?? {};
  const next = nextChapter(pack, track);
  const { done, total, pct } = courseProgress(pack, track);
  const start = useRef<HTMLButtonElement>(null);
  const startId = chapterId ?? next?.id;
  // Runs after the dialog's own "focus the first button".
  useEffect(() => { start.current?.focus(); }, []);

  return (
    <ConfirmDialog title={pack.name} wide onCancel={onClose}>
      <p className="muted small mono" role="status">{done} of {total} chapters done · {pct}%</p>
      {!next && <p className="banner">Course finished. It's a trophy on your profile (+{COURSE_TROPHY_XP} XP).</p>}
      <ul className="subs chapter-list">
        {pack.subtopics.map((s, i) => {
          const day = ticked[s.id];
          return (
            <li key={s.id}>
              <span className="mono muted">{i + 1}</span>
              <span className="grow">
                {s.text}
                {s.id === next?.id && <span className="pill">Next</span>}
              </span>
              <span className="muted small mono">{day ? `done ${day}` : ""}</span>
              <button
                ref={s.id === startId ? start : undefined}
                className="btn small"
                aria-label={day ? `Undo done: ${s.text}` : `Mark chapter done: ${s.text}`}
                onClick={() => run({ t: "tickChapter", trackId: track.id, chapterId: s.id, done: !day, on: today })}
              >
                {day ? "Undo" : "Mark chapter done"}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="row">
        <button className="btn" onClick={onClose}>Close chapters</button>
      </div>
    </ConfirmDialog>
  );
}
