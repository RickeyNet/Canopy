import { describe, expect, it } from "vitest";
import { defaultData, migrate, reducer } from "../../src/core/data";
import type { SetupDraft } from "../../src/core/types";

const DRAFT: SetupDraft = {
  plan: {
    pursuing: ["CompTIA"], earned: {}, studying: ["comptia-security-plus"], examDates: { "comptia-security-plus": "2027-02-01" },
    taking: {}, progress: { "comptia-security-plus": { domains: { "1": 3 }, topics: {}, score: "", source: "", scoreDate: "" } }, ticked: {},
  },
  step: "progress",
  item: 0,
};

/** The file as autosave writes it and the app reads it back on the next start. */
const roundTrip = (d: ReturnType<typeof defaultData>) => migrate(JSON.parse(JSON.stringify(d)));

describe("getting started draft", () => {
  it("survives a save and reload", () => {
    const saved = reducer(defaultData(), { t: "saveSetupDraft", draft: DRAFT });
    expect(roundTrip(saved).setupDraft).toEqual(DRAFT);
  });

  it("is dropped by Start studying", () => {
    const saved = reducer(defaultData(), { t: "saveSetupDraft", draft: DRAFT });
    const done = reducer(saved, { t: "saveSetupDraft", draft: null });
    expect("setupDraft" in done).toBe(false);
    expect(roundTrip(done).setupDraft).toBeUndefined();
  });

  it("is ignored when malformed, and an unknown step goes back to the start", () => {
    const file = (setupDraft: unknown) => migrate({ ...defaultData(), setupDraft });
    expect(file({ plan: { ...DRAFT.plan, pursuing: "CompTIA" }, step: "held", item: 0 }).setupDraft).toBeUndefined();
    expect(file({ plan: { ...DRAFT.plan, progress: { x: { score: 5 } } }, step: "held", item: 0 }).setupDraft).toBeUndefined();
    expect(file("nonsense").setupDraft).toBeUndefined();
    expect(file({ ...DRAFT, step: "gone", item: -1 }).setupDraft).toMatchObject({ step: "pursue", item: 0 });
  });

  it("is absent from older files", () => {
    expect("setupDraft" in migrate(defaultData())).toBe(false);
  });
});
