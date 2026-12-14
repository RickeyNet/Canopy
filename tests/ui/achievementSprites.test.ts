import { describe, expect, it } from "vitest";
import { achievements } from "../../src/core/achievements";
import { defaultData } from "../../src/core/data";
import { PALETTE, SPRITES } from "../../src/ui/achievementSprites";

describe("achievement creatures", () => {
  it("every achievement has its own creature", () => {
    const ids = achievements(defaultData(), "2026-12-13").map((a) => a.id);
    expect(ids.filter((id) => !SPRITES[id])).toEqual([]);
    const names = ids.map((id) => SPRITES[id].name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("each is 16x16 in palette colours", () => {
    for (const [id, s] of Object.entries(SPRITES)) {
      expect(s.rows.length, id).toBe(16);
      for (const row of s.rows) {
        expect(row.length, id).toBe(16);
        expect([...row].filter((c) => c !== "." && !(c in PALETTE)), id).toEqual([]);
      }
    }
  });
});
