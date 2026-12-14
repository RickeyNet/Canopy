import { describe, expect, it } from "vitest";
import { clampDay, monthGrid, parseDay } from "../../src/core/dates";

describe("date picker days", () => {
  it("reads typed dates and rejects ones that don't exist", () => {
    expect(parseDay("2026-12-13")).toBe("2026-12-13");
    expect(parseDay(" 2026-1-5 ")).toBe("2026-01-05");
    expect(parseDay("2028-02-29")).toBe("2028-02-29");
    for (const bad of ["", "2027-02-29", "2026-13-01", "2026-04-31", "26-01-05", "0026-01-05", "12/13/2026", "2026-12"]) expect(parseDay(bad)).toBeNull();
  });
  it("keeps a day inside its bounds", () => {
    expect(clampDay("2026-01-05", "2026-02-01")).toBe("2026-02-01");
    expect(clampDay("2026-03-05", undefined, "2026-02-01")).toBe("2026-02-01");
    expect(clampDay("2026-01-15", "2026-01-01", "2026-02-01")).toBe("2026-01-15");
  });
  it("lays a month out in six weeks from Sunday", () => {
    const grid = monthGrid("2026-12-13");
    expect(grid).toHaveLength(42);
    expect(grid[0]).toBe("2026-11-29");
    expect(grid[2]).toBe("2026-12-01");
    expect(grid[41]).toBe("2027-01-09");
    expect(monthGrid("2026-02-28")[0]).toBe("2026-02-01");
  });
});
