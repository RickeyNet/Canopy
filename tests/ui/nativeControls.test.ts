import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const files = readdirSync("src/ui", { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f));

describe("native dropdowns and date fields", () => {
  it("src/ui uses Select, Combobox and DatePicker instead", () => {
    expect(files.length).toBeGreaterThan(20);
    const native = /<select\b|<datalist\b|type=\{?["']date["']/;
    expect(files.filter((f) => native.test(readFileSync(`src/ui/${f}`, "utf8")))).toEqual([]);
  });
});
