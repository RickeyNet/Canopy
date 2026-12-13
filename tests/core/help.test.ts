import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defaultData, migrate, reducer } from "../../src/core/data";
import { parseReleases } from "../../src/core/releases";
import { checkFailureMessage, updateCheckDue } from "../../src/core/update";
import { linkedPage, searchWiki, WIKI_ORDER, wikiPages } from "../../src/core/wiki";

const load = (settings: object) => migrate({ ...defaultData(), settings: { ...defaultData().settings, ...settings } }).settings;

describe("check on startup", () => {
  it("is on by default and repaired when it isn't a boolean", () => {
    expect(defaultData().settings.checkUpdatesOnStart).toBe(true);
    expect(load({ checkUpdatesOnStart: false }).checkUpdatesOnStart).toBe(false);
    expect(load({ checkUpdatesOnStart: "no" }).checkUpdatesOnStart).toBe(true);
    expect(load({ lastUpdateCheck: "2026-12-13" }).lastUpdateCheck).toBe("2026-12-13");
    expect("lastUpdateCheck" in load({ lastUpdateCheck: 5 })).toBe(false);
    expect("lastUpdateCheck" in load({ lastUpdateCheck: "yesterday" })).toBe(false);
  });
  it("is due at most once a day, and never when off", () => {
    const d = reducer(defaultData(), { t: "setSettings", s: { lastUpdateCheck: "2026-12-13" } }).settings;
    expect(updateCheckDue(defaultData().settings, "2026-12-13")).toBe(true);
    expect(updateCheckDue(d, "2026-12-13")).toBe(false);
    expect(updateCheckDue(d, "2026-12-14")).toBe(true);
    expect(updateCheckDue({ checkUpdatesOnStart: false }, "2026-12-14")).toBe(false);
  });
  it("tells a missing release from being offline", () => {
    expect(checkFailureMessage("Could not fetch a valid release JSON from the remote")).toMatch(/no published release/);
    expect(checkFailureMessage("error sending request for url")).toMatch(/internet connection/);
  });
});

describe("parseReleases", () => {
  const r = (tag: string, extra: object = {}) => ({ tag_name: tag, name: `Skilltree ${tag}`, body: "Notes", published_at: "2026-12-13T10:00:00Z", ...extra });
  it("keeps the newest published releases", () => {
    const got = parseReleases([r("v0.5.0", { draft: true }), r("v0.4.0"), r("v0.4.0-test", { prerelease: true }), r("v0.3.0"), r("v0.2.0"), r("v0.1.0")]);
    expect(got.map((x) => x.version)).toEqual(["0.4.0", "0.3.0", "0.2.0"]);
    expect(got[0]).toEqual({ version: "0.4.0", title: "Skilltree v0.4.0", notes: "Notes", date: "2026-12-13" });
  });
  it("reads nothing from an answer that isn't a list, and fills gaps", () => {
    expect(parseReleases({ message: "Not Found" })).toEqual([]);
    expect(parseReleases([null, { tag_name: "v1.0.0", name: "", body: null }])).toEqual([{ version: "1.0.0", title: "Version 1.0.0", notes: "", date: "" }]);
  });
});

describe("guide", () => {
  const dir = "docs/wiki";
  const pages = wikiPages(Object.fromEntries(readdirSync(dir).map((n) => [`${dir}/${n}`, readFileSync(`${dir}/${n}`, "utf8")])));
  it("has every page, in order", () => {
    expect(pages.map((p) => p.id)).toEqual(WIKI_ORDER);
    expect(pages[0].title).toBe("Home");
  });
  it("links only to pages that exist or to the web", () => {
    for (const p of pages) {
      for (const [, href] of p.text.matchAll(/\]\(([^)]+)\)/g)) {
        if (!href.startsWith("https://")) expect(linkedPage(pages, href), `${p.id}: ${href}`).toBeDefined();
      }
    }
  });
  it("finds pages holding every word, title matches first", () => {
    expect(searchWiki(pages, "  ")).toHaveLength(pages.length);
    expect(searchWiki(pages, "PROCEDURE")[0].id).toBe("Procedures");
    expect(searchWiki(pages, "freeze streak").map((p) => p.id)).toContain("Logging-study-XP-streaks-and-quests");
    expect(searchWiki(pages, "zebra")).toEqual([]);
  });
});
