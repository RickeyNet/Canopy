import { describe, expect, it } from "vitest";
import { currentConfidence, lastStudied } from "../../src/core/confidence";
import { buildCustomCourse } from "../../src/core/customCourse";
import { defaultData, reducer } from "../../src/core/data";
import { computePace } from "../../src/core/nextSteps";
import {
  NO_PROGRESS, domainRating, initialPlan, onboardingSteps, progressPacks, rateDomain, scoreProblem, skipProgress, startActions,
  topicRating, type OnboardingPlan,
} from "../../src/core/onboarding";
import { listPacks, loadPack } from "../../src/core/packs";
import { computeStreak } from "../../src/core/streak";
import { isCoursePack, type CertPack } from "../../src/core/types";
import { totalXp, xpByEntry } from "../../src/core/xp";

const T = "2026-12-12";
const NOW = "2026-12-12T15:00:00.000Z";
const packs = listPacks();
const cert = loadPack("scor-350-701") as CertPack;
const course = packs.filter(isCoursePack).find((c) => c.platform === "boot.dev")!;
const [d1, d2] = cert.domains.map((d) => d.id);
const inD1 = cert.subtopics.filter((s) => s.domainId === d1);
const progress = {
  ...rateDomain(cert, NO_PROGRESS, d1, 3),
  topics: { [inD1[0].id]: 5 as const },
  score: "720", source: "Boson ExSim", scoreDate: "2026-12-10",
};
const plan = (over: Partial<OnboardingPlan> = {}): OnboardingPlan => ({
  ...initialPlan([], packs), pursuing: ["Cisco", "boot.dev"], studying: [cert.id], taking: { [course.id]: "" }, ...over,
});
const start = (p: OnboardingPlan) => startActions(packs, p, T, defaultData(), NOW).reduce(reducer, defaultData());

describe("onboarding progress step", () => {
  it("walks the picked certs, then courses, and only when something is picked", () => {
    expect(progressPacks(packs, plan()).map((p) => p.id)).toEqual([cert.id, course.id]);
    expect(onboardingSteps(packs, plan())).toContain("progress");
    expect(onboardingSteps(packs, plan({ studying: [], taking: {} }))).not.toContain("progress");
  });

  it("applies a domain rating to every topic, with topic ratings over it", () => {
    expect(topicRating(progress, inD1[0])).toBe(5);
    expect(topicRating(progress, inD1[1])).toBe(3);
    expect(domainRating(cert, progress, d1)).toBeUndefined();
    expect(domainRating(cert, progress, d2)).toBeUndefined();
    const again = rateDomain(cert, progress, d1, 2);
    expect(domainRating(cert, again, d1)).toBe(2);
    expect(again.topics).toEqual({});
  });

  it("rates the track, logs the exam as backfill and pays no XP", () => {
    const d = start(plan({ progress: { [cert.id]: progress }, examDates: { [cert.id]: "2027-03-01" }, ticked: { [course.id]: [course.subtopics[3].id] }, taking: { [course.id]: course.subtopics[1].id } }));
    const track = d.tracks.find((t) => t.packId === cert.id)!;
    expect(track.examDate).toBe("2027-03-01");
    expect(currentConfidence(d, track.id, inD1[0].id)).toBe(5);
    expect(currentConfidence(d, track.id, inD1[1].id)).toBe(3);
    expect(d.confidence).toHaveLength(inD1.length);
    expect(d.entries).toHaveLength(1);
    expect(d.entries.every((e) => e.backfill)).toBe(true);
    expect(d.entries[0]).toMatchObject({ type: "practice-exam", trackId: track.id, score: 720, minutes: 0 });
    expect(d.sources).toMatchObject([{ id: d.entries[0].sourceId, kind: "practice-exam", name: "Boson ExSim" }]);
    expect(lastStudied(d, track.id, inD1[0].id)).toBe("2026-12-10");
    expect(Object.keys(d.tracks.find((t) => t.packId === course.id)!.chaptersDone!)).toEqual([0, 1, 3].map((i) => course.subtopics[i].id));
    expect(totalXp(d)).toBe(0);
    expect(computeStreak(d, T, () => false).current).toBe(0);
    // Already-known ratings are not this week's progress.
    expect(computePace(d, cert, track, T).gainedPerDayLast7).toBe(0);
  });

  it("pays no improvement bonus for the onboarding score, even over an older one", () => {
    let d = start(plan({ progress: { [cert.id]: { ...progress, score: "500" } } }));
    d = startActions(packs, plan({ progress: { [cert.id]: { ...progress, score: "900", scoreDate: T } } }), T, d, NOW).reduce(reducer, d);
    expect(d.sources).toHaveLength(1);
    expect([...xpByEntry(d).values()]).toEqual([0, 0]);
  });

  it("leaves a skipped track at zero", () => {
    const p = plan({ progress: { [cert.id]: progress }, examDates: { [cert.id]: "2027-03-01" }, ticked: { [course.id]: [course.subtopics[0].id] }, taking: { [course.id]: course.subtopics[1].id } });
    const d = start(skipProgress(skipProgress(p, cert.id), course.id));
    expect(d.confidence).toEqual([]);
    expect(d.entries).toEqual([]);
    expect(d.sources).toEqual([]);
    expect(d.tracks.find((t) => t.packId === cert.id)!.examDate).toBeUndefined();
    expect(d.tracks.find((t) => t.packId === course.id)!.chaptersDone).toEqual({});
  });

  it("works for a custom course", () => {
    const built = buildCustomCourse(defaultData(), { name: "My course", platform: "Custom", skills: ["go"], otherSkills: "", chapters: "One\nTwo\nThree" }, T);
    const pack = built.pack!;
    const base = reducer(defaultData(), { t: "addPack", pack });
    const all = listPacks(base.customPacks);
    const p: OnboardingPlan = { ...initialPlan([], all), pursuing: ["Custom"], taking: { [pack.id]: "" }, ticked: { [pack.id]: [pack.subtopics[2].id] } };
    const d = startActions(all, p, T, base, NOW).reduce(reducer, base);
    expect(d.tracks[0].chaptersDone).toEqual({ [pack.subtopics[2].id]: T });
    expect(totalXp(d)).toBe(0);
  });

  it("asks for a full, sensible practice-exam result or none", () => {
    expect(scoreProblem(cert, NO_PROGRESS, T)).toBeNull();
    expect(scoreProblem(cert, progress, T)).toBeNull();
    expect(scoreProblem(cert, { ...progress, score: "" }, T)).not.toBeNull();
    expect(scoreProblem(cert, { ...progress, score: String(cert.scoreScale + 1) }, T)).not.toBeNull();
    expect(scoreProblem(cert, { ...progress, source: " " }, T)).not.toBeNull();
    expect(scoreProblem(cert, { ...progress, scoreDate: "2026-12-13" }, T)).not.toBeNull();
  });
});
