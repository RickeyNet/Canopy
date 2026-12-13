import { localDay } from "./dates";
import type { AppData, CertPack, Day, LogEntry, Source } from "./types";

/** Sources that belong to one track. */
export function trackSources(data: AppData, trackId: string): Source[] {
  return data.sources.filter((s) => s.trackId === trackId);
}

/** Sessions logged on one track (History lists and edits only the active goal's). */
export function trackEntries(data: AppData, trackId: string): LogEntry[] {
  return data.entries.filter((e) => e.trackId === trackId);
}

const byTime = (a: LogEntry, b: LogEntry) => Date.parse(a.at) - Date.parse(b.at);

/** Newest practice-exam percentage per domain for a track. */
export function latestDomainScores(data: AppData, trackId: string): Record<string, number> {
  const out: Record<string, number> = {};
  const exams = data.entries.filter((e) => e.trackId === trackId && e.domainScores).sort(byTime);
  for (const e of exams) Object.assign(out, e.domainScores);
  return out;
}

export function scoreTrend(data: AppData, sourceId: string) {
  return data.entries
    .filter((e) => e.type === "practice-exam" && e.sourceId === sourceId)
    .sort(byTime)
    .map((e) => ({ at: e.at, examLabel: e.examLabel, score: e.score, domainScores: e.domainScores }));
}

/** Chart series for a score trend: one slot per attempt, null where that attempt has no score. */
export function examChart(trend: ReturnType<typeof scoreTrend>, pack: Pick<CertPack, "scoreScale" | "passingScore" | "domains">) {
  return {
    attempts: trend.map((t) => ({ day: localDay(t.at), label: t.examLabel ?? "" })),
    /** Top of the overall axis; domain scores are percentages. */
    max: pack.scoreScale,
    passing: pack.passingScore,
    overall: trend.map((t) => t.score ?? null),
    domains: pack.domains.map((d) => ({ id: d.id, name: d.name, values: trend.map((t) => t.domainScores?.[d.id] ?? null) })),
  };
}

/** Indexes of each unbroken run of scores, so a line never crosses an attempt that has none. */
export function lineRuns(values: (number | null)[]): number[][] {
  const runs: number[][] = [];
  values.forEach((v, i) => {
    if (v === null) return;
    const last = runs[runs.length - 1];
    if (last && last[last.length - 1] === i - 1) last.push(i);
    else runs.push([i]);
  });
  return runs;
}

/** One backfill video entry per course section, dated at local noon. */
export function backfillCourse(source: Source, completedOn: Day, minutesPerSection: number): LogEntry[] {
  return (source.sections ?? []).map((sec) => ({
    id: `bf-${source.id}-${sec.id}`,
    at: `${completedOn}T12:00:00`,
    trackId: source.trackId,
    type: "video",
    minutes: minutesPerSection,
    subtopicIds: [...sec.subtopicIds],
    sourceId: source.id,
    note: `${source.name}: ${sec.name}`,
    backfill: true,
  }));
}

/** Map a domain score percentage to a suggested confidence level. */
export function suggestConfidence(pct: number): number {
  if (pct < 60) return 1;
  if (pct < 70) return 2;
  if (pct < 80) return 3;
  if (pct < 90) return 4;
  return 5;
}
