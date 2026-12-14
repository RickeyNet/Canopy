import type { AppData, CertTrack, Confidence, ConfidenceEvent, EntryType, LogEntry } from "../../src/core/types";
import { defaultData } from "../../src/core/data";
import { loadPack } from "../../src/core/packs";

export const pack = loadPack("scor-350-701");
export const TRACK = "scor";
export const track: CertTrack = { id: TRACK, packId: pack.id, targetConfidence: 4 };

export function mkData(over: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 4,
    profile: { earned: [], activeTrackIds: [TRACK], viewTrackId: TRACK },
    tracks: [{ ...track }],
    entries: [],
    confidence: [],
    sources: [],
    quests: [],
    projects: [],
    tasks: [],
    todos: [],
    focusSessions: [],
    breaks: [],
    customPacks: [],
    procedures: [],
    degrees: [],
    customDegrees: [],
    testHistory: [],
    recentStems: {},
    focusRun: { state: { phase: "idle", done: 0 }, prompt: [] },
    settings: defaultData().settings,
    ...over,
  };
}

let n = 0;
export function entry(at: string, type: EntryType, minutes: number, extra: Partial<LogEntry> = {}): LogEntry {
  return { id: `e${++n}`, at, trackId: TRACK, type, minutes, subtopicIds: [], ...extra };
}

export function conf(at: string, subtopicId: string, value: Confidence, trackId = TRACK): ConfidenceEvent {
  return { at, trackId, subtopicId, value };
}

/** Set every subtopic to a confidence at a time. */
export function allConf(at: string, value: Confidence) {
  return pack.subtopics.map((s) => conf(at, s.id, value));
}
