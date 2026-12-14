import { describe, expect, it } from "vitest";
import { defaultData, reducer } from "../../src/core/data";
import {
  canStart, chosenDegree, compareOptions, courseOptions, degreeOptions, heldOptions, initialPlan, onboardingSteps, pursuitOptions,
  startActions, studyOptions, OTHER_SCHOOL,
  type OnboardingPlan,
} from "../../src/core/onboarding";
import { listPacks } from "../../src/core/packs";
import { DEGREE_PACKS, degreeLevel, listDegrees } from "../../src/core/packs/degrees";
import { COURSE_PLATFORMS, VENDORS, isCoursePack } from "../../src/core/types";
import { mkData, TRACK } from "./fixtures";

const T = "2026-12-12";
const packs = listPacks();
const course = packs.filter(isCoursePack).find((c) => c.platform === "boot.dev")!;
const plan = (over: Partial<OnboardingPlan> = {}): OnboardingPlan => ({ ...initialPlan([], packs), ...over });

describe("onboarding: nothing is picked by default", () => {
  it("starts empty on a fresh file and can't start", () => {
    const p = initialPlan(defaultData().profile.earned, packs);
    expect(p).toEqual({ pursuing: [], earned: {}, studying: [], examDates: {}, taking: {}, progress: {}, ticked: {} });
    expect(canStart(packs, p)).toBe(false);
    expect(startActions(packs, p, T)).toEqual([]);
  });

  it("keeps earned certs after 'I passed' and chooses their vendor, but studies nothing", () => {
    const p = initialPlan([{ packId: "ccna-200-301", on: "2026-01-02" }, { packId: "nope" }], packs);
    expect(p.pursuing).toEqual(["Cisco"]);
    expect(p.earned).toEqual({ "ccna-200-301": "2026-01-02" });
    expect(p.studying).toEqual([]);
  });

  it("offers every vendor and platform that has a pack, in list order", () => {
    const o = pursuitOptions(packs);
    expect(o.vendors).toEqual(VENDORS.filter((v) => ["CompTIA", "Cisco", "AWS", "Microsoft", "Palo Alto Networks", "HPE Aruba Networking", "Hack The Box"].includes(v)));
    expect(o.vendors).toEqual(VENDORS);
    expect(o.platforms).toEqual(COURSE_PLATFORMS.filter((p) => p !== "Custom"));
  });
});

describe("onboardingSteps", () => {
  it("shows only the first and last step until something is chosen", () => {
    expect(onboardingSteps(packs, plan())).toEqual(["pursue", "review"]);
  });

  it("shows cert steps for a vendor and the course step for a platform", () => {
    expect(onboardingSteps(packs, plan({ pursuing: ["AWS"] }))).toEqual(["pursue", "held", "studying", "review"]);
    expect(onboardingSteps(packs, plan({ pursuing: ["boot.dev"] }))).toEqual(["pursue", "courses", "review"]);
  });

  it("skips the studying step when every cert of the vendor is held", () => {
    const aws = heldOptions(packs, plan({ pursuing: ["AWS"] }));
    const p = plan({ pursuing: ["AWS"], earned: Object.fromEntries(aws.map((c) => [c.id, ""])) });
    expect(studyOptions(packs, p)).toEqual([]);
    expect(onboardingSteps(packs, p)).toEqual(["pursue", "held", "review"]);
  });

  it("offers the Palo Alto Networks packs once that vendor is chosen", () => {
    const p = plan({ pursuing: ["Palo Alto Networks"] });
    const ids = heldOptions(packs, p).map((c) => c.id);
    expect(ids).toHaveLength(22);
    expect(ids.every((id) => id.startsWith("panw-"))).toBe(true);
    expect(studyOptions(packs, p).map((c) => c.id)).toEqual(expect.arrayContaining(["panw-cyber-practitioner", "panw-ngfw-engineer"]));
    expect(onboardingSteps(packs, p)).toEqual(["pursue", "held", "studying", "review"]);
  });

  it("offers the HPE Aruba Networking packs once that vendor is chosen", () => {
    const p = plan({ pursuing: ["HPE Aruba Networking"] });
    expect(heldOptions(packs, p).map((c) => c.id).sort()).toEqual([
      "aruba-campus-assoc-hpe6-a85", "aruba-campus-pro-hpe7-a01", "aruba-security-assoc-hpe6-a78", "aruba-security-pro-hpe7-a02",
      "aruba-switching-assoc-hpe6-a86", "aruba-switching-pro-hpe7-a08",
    ]);
    expect(studyOptions(packs, { ...p, earned: { "aruba-campus-assoc-hpe6-a85": "" } }).map((c) => c.id)).not.toContain("aruba-campus-assoc-hpe6-a85");
    expect(onboardingSteps(packs, p)).toEqual(["pursue", "held", "studying", "review"]);
  });

  it("offers every CompTIA pack once CompTIA is chosen", () => {
    const p = plan({ pursuing: ["CompTIA"] });
    expect(heldOptions(packs, p).map((c) => c.id).sort()).toEqual([
      "aplus-220-1201", "aplus-220-1202", "cloudplus-cv0-004", "cysa-cs0-004", "dataplus-da0-002", "linuxplus-xk0-006",
      "netplus-n10-009", "pentest-pt0-003", "secplus-sy0-801", "securityx-cas-005", "serverplus-sk0-005",
    ]);
    expect(studyOptions(packs, { ...p, earned: { "aplus-220-1201": "" } }).map((c) => c.id)).not.toContain("aplus-220-1201");
  });

  it("limits each list to the chosen vendors and platforms", () => {
    const p = plan({ pursuing: ["Cisco", "boot.dev"] });
    expect(heldOptions(packs, p).every((c) => c.vendor === "Cisco")).toBe(true);
    expect(courseOptions(packs, p).every((c) => c.platform === "boot.dev")).toBe(true);
  });
});

describe("startActions", () => {
  it("makes the first studied cert the goal, starts the rest with their exam dates, then the courses", () => {
    const p = plan({
      pursuing: ["Cisco", "AWS", "boot.dev"],
      earned: { "ccna-200-301": "2026-01-02" },
      studying: ["scor-350-701", "aws-clf-c02"],
      examDates: { "scor-350-701": "2027-03-01", "aws-clf-c02": "2027-04-01" },
      taking: { [course.id]: course.subtopics[1].id },
    });
    const acts = startActions(packs, p, T);
    expect(acts.filter((a) => a.t === "setEarned" && a.earned)).toEqual([
      { t: "setEarned", packId: "ccna-200-301", earned: true, on: "2026-01-02" },
    ]);
    expect(acts.filter((a) => a.t !== "setEarned")).toEqual([
      { t: "setActiveGoal", packId: "scor-350-701", examDate: "2027-03-01" },
      { t: "startCert", packId: "aws-clf-c02", examDate: "2027-04-01" },
      { t: "startCourse", packId: course.id, doneUpTo: course.subtopics[1].id, on: T },
    ]);

    const d = acts.reduce(reducer, defaultData());
    expect(d.profile.activeTrackIds).toEqual(["scor-350-701", "aws-clf-c02", course.id]);
    expect(d.profile.viewTrackId).toBe("scor-350-701");
    expect(d.tracks.find((t) => t.packId === "aws-clf-c02")?.examDate).toBe("2027-04-01");
    expect(d.profile.earned).toEqual([{ packId: "ccna-200-301", on: "2026-01-02" }]);
  });

  it("starts with courses only", () => {
    const p = plan({ pursuing: ["boot.dev"], taking: { [course.id]: "" } });
    expect(canStart(packs, p)).toBe(true);
    expect(startActions(packs, p, T).filter((a) => a.t !== "setEarned")).toEqual([{ t: "startCourse", packId: course.id, on: T }]);
  });

  it("ignores picks from a vendor or platform that was unchosen, and held certs", () => {
    const p = plan({
      pursuing: ["CompTIA"],
      earned: { "ccna-200-301": "" },
      studying: ["scor-350-701"],
      taking: { [course.id]: "" },
    });
    expect(canStart(packs, p)).toBe(false);
    const held = plan({ pursuing: ["Cisco"], earned: { "ccna-200-301": "" }, studying: ["ccna-200-301"] });
    expect(canStart(packs, held)).toBe(false);
  });
});

describe("startCert with an exam date", () => {
  it("sets the exam day on a new or existing track", () => {
    const d = reducer(mkData(), { t: "startCert", packId: "ccna-200-301", examDate: "2027-05-05" });
    expect(d.tracks.find((t) => t.packId === "ccna-200-301")?.examDate).toBe("2027-05-05");
    const none = reducer(mkData(), { t: "setActiveTracks", ids: [] });
    const again = reducer(none, { t: "startCert", packId: "scor-350-701", examDate: "2027-06-06" });
    expect(again.tracks).toHaveLength(1);
    expect(again.tracks[0]).toMatchObject({ id: TRACK, examDate: "2027-06-06" });
  });
});

describe("onboarding: college degree", () => {
  const WGU = "Western Governors University";
  const passedOn = { status: "passed" as const, on: "2026-11-20" };
  const firstTerm = { C458: passedOn, D685: passedOn, D270: passedOn, E004: passedOn };
  it("offers the degree step once the school is picked, and compare once a course is done", () => {
    expect(degreeOptions(plan({ pursuing: [WGU] })).map((d) => d.id)).toEqual(DEGREE_PACKS.map((d) => d.id));
    expect(onboardingSteps(packs, plan({ pursuing: [WGU] }))).toEqual(["pursue", "degree", "review"]);
    const picked = plan({ pursuing: [WGU], degree: { packId: "wgu-bscsia", courses: {} } });
    expect(onboardingSteps(packs, picked)).toEqual(["pursue", "degree", "review"]);
    const done = { ...picked, degree: { packId: "wgu-bscsia", courses: firstTerm } };
    expect(onboardingSteps(packs, done)).toEqual(["pursue", "degree", "compare", "review"]);
    // Compared with the school's other programs at the same level: bachelor's with bachelor's.
    const compared = compareOptions(done);
    expect(compared.map((d) => d.id)).toEqual(expect.arrayContaining(["wgu-bscs", "wgu-bsswe", "wgu-bsit", "wgu-bscne"]));
    expect(compared.some((d) => d.id === "wgu-bscsia" || degreeLevel(d) !== "Bachelor's")).toBe(false);
    expect(compareOptions({ ...done, degree: { packId: "wgu-msit", courses: { E011: passedOn } } }).map((d) => d.id))
      .toEqual(DEGREE_PACKS.filter((d) => degreeLevel(d) === "Master's" && d.id !== "wgu-msit").map((d) => d.id));
    // Unpicking the school drops the degree.
    expect(chosenDegree({ ...done, pursuing: [] })).toBeUndefined();
    expect(canStart(packs, { ...done, pursuing: [] })).toBe(false);
  });
  it("'Another school' shows the degree step, with the custom degrees of schools that have no bundled program", () => {
    expect(onboardingSteps(packs, plan({ pursuing: [OTHER_SCHOOL] }))).toEqual(["pursue", "degree", "review"]);
    const mine = { ...listDegrees()[0], id: "custom-degree-x", school: "State University" };
    const wguCopy = { ...listDegrees()[0], id: "custom-degree-y" };
    expect(degreeOptions(plan({ pursuing: [OTHER_SCHOOL] }), [...listDegrees(), mine, wguCopy]).map((d) => d.id)).toEqual(["custom-degree-x"]);
  });
  it("a degree alone can start: Start makes its track with the ticked courses, nothing else", () => {
    const p = plan({ pursuing: [WGU], degree: { packId: "wgu-bscsia", courses: firstTerm } });
    expect(canStart(packs, p)).toBe(true);
    const acts = startActions(packs, p, T);
    expect(acts.filter((a) => a.t !== "setEarned")).toEqual([{ t: "startDegree", packId: "wgu-bscsia", courses: firstTerm }]);
    const d = acts.reduce(reducer, defaultData());
    expect(d.degrees).toEqual([{ id: "wgu-bscsia", packId: "wgu-bscsia", courses: firstTerm, terms: [] }]);
    expect(d.profile).toMatchObject({ activeTrackIds: [], degreeId: "wgu-bscsia", earned: [] });
  });
  it("marks a cert earned beside a passed course only when the user chose to", () => {
    const p = plan({
      pursuing: [WGU], degree: { packId: "wgu-bscsia", courses: { D325: passedOn } },
      degreeCerts: { "netplus-n10-009": "2026-11-20" },
    });
    const d = startActions(packs, p, T).reduce(reducer, defaultData());
    expect(d.profile.earned).toEqual([{ packId: "netplus-n10-009", on: "2026-11-20" }]);
    const none = startActions(packs, { ...p, degreeCerts: {} }, T).reduce(reducer, defaultData());
    expect(none.profile.earned).toEqual([]);
  });
});
