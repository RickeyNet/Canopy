import { describe, expect, it } from "vitest";
import { courseProgress, nextChapter } from "../../src/core/courses";
import { buildCustomCourse, isEditableCourse, lostTicks, parseChapters, parseSkills, type CourseDraft } from "../../src/core/customCourse";
import { defaultData, migrate, reducer } from "../../src/core/data";
import { findPack, packDeleteBlock, readPackFile, validatePack } from "../../src/core/packs";
import { COURSE_PLATFORMS, type AppData, type CoursePack } from "../../src/core/types";
import { entry } from "./fixtures";

const T = "2026-12-12";
const draft = (over: Partial<CourseDraft> = {}): CourseDraft => ({
  name: "My Mimo Python", platform: "Mimo", skills: ["python"], otherSkills: "", chapters: "Basics\nLoops\nLists", ...over,
});
function built(data: AppData, d: CourseDraft, editing?: string): CoursePack {
  const r = buildCustomCourse(data, d, T, editing);
  if (!r.pack) throw new Error(r.errors.join("; "));
  return r.pack;
}
const errorsOf = (d: CourseDraft, data = defaultData()) => buildCustomCourse(data, d, T).errors ?? [];

/** The course added and started, with `upTo` chapters done. */
function started(upTo = "2"): { data: AppData; pack: CoursePack; trackId: string } {
  let data = defaultData();
  const pack = built(data, draft());
  data = reducer(data, { t: "addPack", pack });
  data = reducer(data, { t: "startCourse", packId: pack.id, doneUpTo: upTo, on: T });
  return { data, pack, trackId: data.tracks[0].id };
}
function edit(data: AppData, id: string, chapters: string): { data: AppData; pack: CoursePack } {
  const pack = built(data, draft({ chapters }), id);
  const next = reducer(data, { t: "updateCourse", pack });
  return { data: next, pack: findPack(id, next.customPacks) as CoursePack };
}
const doneNames = (data: AppData, pack: CoursePack) =>
  pack.subtopics.filter((s) => data.tracks[0].chaptersDone?.[s.id]).map((s) => s.text);

describe("parsing the pasted chapter list", () => {
  it("takes one chapter per line, trims them and drops blank lines", () => {
    expect(parseChapters("\r\n  Python Basics \r\n\r\n\tTypes  &  Comparisons\n   \nLoops\n")).toEqual({
      chapters: ["Python Basics", "Types & Comparisons", "Loops"], duplicates: [],
    });
  });

  it("names each repeated chapter once, ignoring capitals and spacing", () => {
    expect(parseChapters("Loops\nLists\n  loops \nLOOPS\nLists").duplicates).toEqual(["Loops", "Lists"]);
    expect(errorsOf(draft({ chapters: "Loops\nloops" }))).toEqual(["Each chapter needs its own name. Listed more than once: Loops."]);
  });

  it("asks for at least one chapter", () => {
    expect(errorsOf(draft({ chapters: " \n\n" }))).toEqual(["Paste at least one chapter, one per line."]);
  });
});

describe("skills", () => {
  it("joins the picked ones with the typed ones, lower case and once each", () => {
    expect(parseSkills(["python"], " SQL, Data Structures ,python,")).toEqual({ skills: ["python", "sql", "data-structures"], invalid: [] });
  });

  it("refuses a course with no skill, and a skill that can't be a tag", () => {
    expect(errorsOf(draft({ skills: [], otherSkills: " , " }))).toEqual(["Pick or type at least one skill."]);
    expect(errorsOf(draft({ otherSkills: "c/c++" })).join()).toMatch(/c\/c\+\+/);
  });
});

describe("building a custom course", () => {
  it("is a valid one-part course on every platform, with chapters in order", () => {
    for (const platform of COURSE_PLATFORMS) {
      const p = built(defaultData(), draft({ platform }));
      expect(validatePack(p), platform).toEqual([]);
      expect(p).toMatchObject({ kind: "course", id: "custom-my-mimo-python", platform, skills: ["python"], retrieved: T });
      expect(p.subtopics.map((s) => [s.id, s.text])).toEqual([["1", "Basics"], ["2", "Loops"], ["3", "Lists"]]);
    }
  });

  it("asks for a name and reports it together with the other problems", () => {
    expect(errorsOf(draft({ name: "  ", chapters: "" }))).toEqual(["Enter a course name.", "Paste at least one chapter, one per line."]);
  });

  it("gets an id no other pack has, whatever the name", () => {
    const d = reducer(defaultData(), { t: "addPack", pack: built(defaultData(), draft()) });
    expect(built(d, draft()).id).toBe("custom-my-mimo-python-2");
    expect(built(d, draft({ name: "Питон" })).id).toBe("custom-course");
  });

  it("is saved in customPacks, survives a reload, and its exported file imports again", () => {
    const { data, pack } = started();
    expect(migrate(JSON.parse(JSON.stringify(data))).customPacks).toEqual([pack]);
    expect(readPackFile(JSON.stringify(pack, null, 2), []).pack).toEqual(pack);
  });
});

describe("editing a custom course", () => {
  it("keeps the ticks of chapters whose names are unchanged, wherever they move", () => {
    const { data, pack } = started("2");
    const after = edit(data, pack.id, "Setup\nLoops\nLists\nBASICS");
    expect(doneNames(after.data, after.pack)).toEqual(["Loops", "BASICS"]);
    expect(courseProgress(after.pack, after.data.tracks[0])).toMatchObject({ done: 2, total: 4 });
    expect(nextChapter(after.pack, after.data.tracks[0])?.text).toBe("Setup");
  });

  it("drops the tick of a renamed chapter and never gives its id to another", () => {
    const { data, pack } = started("3");
    const gone = edit(data, pack.id, "Basics\nLoops");
    expect(gone.data.tracks[0].chaptersDone).toEqual({ "1": T, "2": T });
    // A chapter added later is new: not ticked, even straight after "Lists" (id 3) was removed.
    const back = edit(gone.data, pack.id, "Basics\nLoops\nDictionaries");
    expect(doneNames(back.data, back.pack)).toEqual(["Basics", "Loops"]);
  });

  it("does not reuse an id that a logged session still points at", () => {
    const { data, pack, trackId } = started("");
    const logged = reducer(data, { t: "addEntry", e: entry("2026-12-12T10:00:00.000Z", "lab", 30, { trackId, subtopicIds: ["3"] }) });
    const after = edit(edit(logged, pack.id, "Basics\nLoops").data, pack.id, "Basics\nLoops\nSets");
    expect(after.pack.subtopics.map((s) => s.id)).toEqual(["1", "2", "4"]);
    expect(after.data.entries[0].subtopicIds).toEqual(["3"]);
  });

  it("counts the ticked chapters an edit would lose", () => {
    const { data, pack } = started("2");
    expect(lostTicks(data, pack, "loops\nBasics")).toBe(0);
    expect(lostTicks(data, pack, "Basics\nWhile loops\nLists")).toBe(1);
  });

  it("keeps the pack id when renamed", () => {
    const { data, pack } = started();
    const next = built(data, draft({ name: "Renamed" }), pack.id);
    expect(next).toMatchObject({ id: pack.id, name: "Renamed" });
    expect(next.domains).toEqual([{ id: "1", name: "Renamed", weight: 100 }]);
  });

  it("only changes a custom course that is already there, and only to a valid one", () => {
    const { data, pack } = started();
    expect(reducer(data, { t: "updateCourse", pack: { ...pack, id: "nope" } })).toBe(data);
    expect(reducer(data, { t: "updateCourse", pack: { ...pack, id: "mimo-learn-python" } })).toBe(data);
    expect(reducer(data, { t: "updateCourse", pack: { ...pack, subtopics: [] } })).toBe(data);
    expect(buildCustomCourse(data, draft(), T, "mimo-learn-python").errors).toBeDefined();
  });

  it("is offered for one-part custom courses only", () => {
    const p = built(defaultData(), draft());
    expect(isEditableCourse(p)).toBe(true);
    expect(isEditableCourse(findPack("mimo-learn-python")!)).toBe(false);
    expect(isEditableCourse({ ...p, domains: [...p.domains, { id: "2", name: "More", weight: 50 }] })).toBe(false);
  });
});

describe("deleting a custom course", () => {
  it("is blocked while a track uses it and allowed before it is started", () => {
    const { data, pack } = started();
    expect(packDeleteBlock(data, pack.id)).toMatch(/can't be deleted: your study track/);
    expect(reducer(data, { t: "deletePack", id: pack.id })).toBe(data);
    const unused = reducer(defaultData(), { t: "addPack", pack });
    expect(reducer(unused, { t: "deletePack", id: pack.id }).customPacks).toEqual([]);
  });
});
