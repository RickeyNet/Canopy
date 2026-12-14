/** An achievement's pixel-art creature (achievementSprites.ts). Locked ones show as a plain silhouette. */
import { useMemo } from "react";
import { FALLBACK_SPRITE, PALETTE, SPRITES } from "../achievementSprites";

/** One rect per run of same-coloured pixels in a row: a few dozen elements instead of hundreds. */
function runs(rows: string[]) {
  const out: { x: number; y: number; w: number; c: string }[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const c = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === c) end++;
      if (c !== ".") out.push({ x, y, w: end - x, c });
      x = end;
    }
  });
  return out;
}

export function AchievementIcon({ id, unlocked, size = 48 }: { id: string; unlocked: boolean; size?: number }) {
  const sprite = SPRITES[id] ?? FALLBACK_SPRITE;
  const rects = useMemo(() => runs(sprite.rows), [sprite]);
  return (
    <svg className={`ach-icon${unlocked ? "" : " locked"}`} width={size} height={size} viewBox="0 0 16 16"
      shapeRendering="crispEdges" role="img" aria-label={unlocked ? sprite.name : "Locked"}>
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={unlocked ? PALETTE[r.c] : "currentColor"} />
      ))}
    </svg>
  );
}
