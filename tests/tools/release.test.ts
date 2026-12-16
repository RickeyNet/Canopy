import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { chooseVersion, prepareRelease, releaseChangelog } from "../../tools/release.mjs";

describe("release version", () => {
  it("with none asked for, releases the current version if it is unpublished, else raises its patch", () => {
    expect(chooseVersion("", "0.1.9", ["v0.1.9"])).toBe("0.1.10");
    expect(chooseVersion("  ", "1.2.3", [])).toBe("1.2.3");
    expect(chooseVersion("", "0.2.0", ["v0.1.9"])).toBe("0.2.0");
    expect(chooseVersion("", "0.2.0", ["v0.2.0-test"])).toBe("0.2.0");
    expect(() => chooseVersion("", "0.1.0", ["v0.1.0", "v0.3.0"])).toThrow("published release v0.3.0");
  });

  it("takes the version asked for", () => {
    expect(chooseVersion("0.2.0", "0.1.0", ["v0.1.0"])).toBe("0.2.0");
    expect(chooseVersion("v0.1.0", "0.1.0", [])).toBe("0.1.0");
  });

  it("must be newer than every published release", () => {
    expect(() => chooseVersion("0.2.0", "0.1.0", ["v0.2.0"])).toThrow("published release v0.2.0");
    expect(() => chooseVersion("0.9.0", "0.1.0", ["v0.1.0", "v0.10.0"])).toThrow("v0.10.0");
    expect(chooseVersion("0.2.0", "0.1.0", ["v0.2.0-test", "nightly"])).toBe("0.2.0");
  });

  it("refuses anything that is not a plain version", () => {
    for (const bad of ["0.2", "0.2.0-test", "next", "1.2.3; ls"]) {
      expect(() => chooseVersion(bad, "0.1.0", [])).toThrow("is not a version");
    }
  });
});

describe("release changelog", () => {
  const log = "# Changelog\n\n## Unreleased\n\n- New thing.\n\n## 0.1.0 - 2026-01-01\n\n- First.\n";

  it("moves Unreleased under the version and date", () => {
    const { changelog, notes } = releaseChangelog(log, "0.2.0", "2026-02-03");
    expect(notes).toBe("- New thing.");
    expect(changelog).toBe(
      "# Changelog\n\n## Unreleased\n\n## 0.2.0 - 2026-02-03\n\n- New thing.\n\n## 0.1.0 - 2026-01-01\n\n- First.\n",
    );
  });

  it("can retry a version that was never published", () => {
    const once = releaseChangelog(log, "0.2.0", "2026-02-03").changelog;
    expect(releaseChangelog(once, "0.2.0", "2026-02-03").changelog).toBe(once);
    // A review that spans midnight must not generate a second release PR.
    expect(releaseChangelog(once, "0.2.0", "2026-02-04")).toEqual({ changelog: once, notes: "- New thing." });
    const fixed = once.replace("## Unreleased\n", "## Unreleased\n\n- A fix.\n");
    expect(releaseChangelog(fixed, "0.2.0", "2026-02-04").notes).toBe("- A fix.\n- New thing.");
  });

  it("refuses an empty or missing Unreleased section", () => {
    const once = releaseChangelog(log, "0.2.0", "2026-02-03").changelog;
    expect(() => releaseChangelog(once, "0.2.1", "2026-02-03")).toThrow("nothing under Unreleased");
    expect(() => releaseChangelog("# Changelog\n", "0.2.0", "2026-02-03")).toThrow('no "## Unreleased"');
  });
});

describe("preparing a release", () => {
  const files = ["package.json", "package-lock.json", "src-tauri/tauri.conf.json", "src-tauri/Cargo.toml", "src-tauri/Cargo.lock"];
  let dir = "";
  const copy = () => {
    dir = mkdtempSync(join(tmpdir(), "release-"));
    for (const file of files) {
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      cpSync(file, join(dir, file));
    }
    // The real changelog may have nothing unreleased just after a release.
    writeFileSync(join(dir, "CHANGELOG.md"), "# Changelog\n\n## Unreleased\n\n- New thing.\n");
  };
  const read = (file: string) => readFileSync(join(dir, file), "utf8");
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("writes the version to all the project's files and nothing else", () => {
    copy();
    const before = Object.fromEntries(files.map((f) => [f, read(f)]));
    prepareRelease({ dir, input: "99.0.0", publishedTags: [], date: "2026-02-03" });
    const changed = files.map((file) => {
      const was = before[file].split("\n");
      return read(file).split("\n").filter((line, i) => line !== was[i]).map((line) => line.trim());
    });
    expect(changed).toEqual([
      ['"version": "99.0.0",'],
      ['"version": "99.0.0",', '"version": "99.0.0",'],
      ['"version": "99.0.0",'],
      ['version = "99.0.0"'],
      ['version = "99.0.0"'],
    ]);
    expect(read("src-tauri/Cargo.lock")).toContain('name = "canopy"\nversion = "99.0.0"');
    expect(read("CHANGELOG.md")).toContain("## 99.0.0 - 2026-02-03");
  });

  it("builds from the merged version and notes without changing any reviewed file", () => {
    copy();
    const first = prepareRelease({ dir, input: "99.0.0", publishedTags: [], date: "2026-02-03" });
    const reviewed = [...files, "CHANGELOG.md"].map(read);
    expect(prepareRelease({ dir, input: "", publishedTags: [], date: "2026-02-09" })).toEqual(first);
    expect([...files, "CHANGELOG.md"].map(read)).toEqual(reviewed);
  });

  it("writes nothing when the version is refused", () => {
    copy();
    const before = read("package.json");
    expect(() => prepareRelease({ dir, input: "0.0.1", publishedTags: ["v1.0.0"], date: "2026-02-03" })).toThrow();
    expect(read("package.json")).toBe(before);
  });
});
