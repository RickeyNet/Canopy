/** Achievements: derived from the saved data on every render, never stored, and worth no XP. */
import { currentConfidence } from "./confidence";
import { localDay } from "./dates";
import { sessionMinutes } from "./focus";
import { domainOf, packOfTrack } from "./packs";
import { questDoneOn } from "./quests";
import { computeStreak } from "./streak";
import { EXERCISES, isCoursePack, type AppData, type Day, type Exercise } from "./types";

/** The rating (0-5) that counts as confident; also the default target of a track. */
export const CONFIDENT = 4;

export type AchievementGroup = "study" | "focus" | "fitness" | "work";
export const ACHIEVEMENT_GROUPS: AchievementGroup[] = ["study", "focus", "fitness", "work"];

export interface Achievement {
  id: string;
  group: AchievementGroup;
  name: string;
  description: string;
  unlocked: boolean;
  /** Progress towards `need`, never above it. */
  have: number;
  need: number;
}

interface Progress {
  have: number;
  need: number;
}

/** The entry closest to its goal, or `none` when there is nothing to measure. */
function closest(list: Progress[], none: Progress = { have: 0, need: 1 }): Progress {
  return list.reduce<Progress | undefined>((best, p) => (!best || p.have / p.need > best.have / best.need ? p : best), undefined) ?? none;
}

/** Domain coverage, confidence and exam scores are per track: the best track counts. */
function trackProgress(data: AppData) {
  const domains: Progress[] = [];
  const confident: Progress[] = [];
  const exams: Progress[] = [];
  for (const t of data.tracks) {
    const pack = packOfTrack(data, t.id);
    // Course tracks have no ratings or practice exams.
    if (!pack || isCoursePack(pack)) continue;
    const entries = data.entries.filter((e) => e.trackId === t.id);
    const touched = new Set(entries.flatMap((e) => e.subtopicIds).map((id) => domainOf(pack, id)).filter(Boolean));
    domains.push({ have: touched.size, need: pack.domains.length });
    confident.push({
      have: pack.subtopics.filter((s) => currentConfidence(data, t.id, s.id) >= CONFIDENT).length,
      need: pack.subtopics.length,
    });
    if (pack.passingScore !== undefined) {
      const best = entries.reduce((max, e) => (e.type === "practice-exam" ? Math.max(max, e.score ?? 0) : max), 0);
      exams.push({ have: best, need: pack.passingScore });
    }
  }
  return { domains: closest(domains), confident: closest(confident), exam: closest(exams) };
}

export function achievements(data: AppData, today: Day): Achievement[] {
  const out: Achievement[] = [];
  const add = (group: AchievementGroup, id: string, name: string, description: string, { have, need }: Progress) =>
    out.push({ group, id, name, description, unlocked: have >= need, have: Math.min(have, need), need });
  const count = (have: number, need: number): Progress => ({ have, need });

  const streak = computeStreak(data, today, questDoneOn(data)).best;
  const tracks = trackProgress(data);
  add("study", "first-entry", "First entry", "Log your first study session.", count(data.entries.length, 1));
  add("study", "streak-7", "Week streak", "Reach a 7-day study streak.", count(streak, 7));
  add("study", "streak-30", "Month streak", "Reach a 30-day study streak.", count(streak, 30));
  add("study", "streak-100", "Hundred-day streak", "Reach a 100-day study streak.", count(streak, 100));
  add("study", "all-domains", "Full coverage", "Log study on every domain of a cert.", tracks.domains);
  add("study", "all-confident", "Confident throughout", `Rate every topic of a cert ${CONFIDENT}/5 or higher.`, tracks.confident);
  add("study", "exam-pass", "Passing score", "Score at or above passing on a practice exam, for a cert that publishes a passing score.", tracks.exam);

  const rounds = data.focusSessions.filter((s) => s.completed);
  const minutes = rounds.reduce((sum, s) => sum + sessionMinutes(s), 0);
  add("focus", "first-round", "First round", "Finish a focus round.", count(rounds.length, 1));
  add("focus", "rounds-100", "Hundred rounds", "Finish 100 focus rounds.", count(rounds.length, 100));
  add("focus", "hours-50", "Fifty hours", "Spend 50 hours in finished focus rounds.", count(Math.floor(minutes / 60), 50));

  const reps: Record<Exercise, number> = { pushups: 0, dips: 0, pullups: 0 };
  const water = new Map<Day, number>();
  for (const b of data.breaks) {
    if (b.result !== "done") continue;
    if (b.exercise !== "water") reps[b.exercise] += b.reps;
    else water.set(localDay(b.at), (water.get(localDay(b.at)) ?? 0) + b.reps);
  }
  for (const ex of EXERCISES) {
    add("fitness", `${ex}-100`, `100 ${ex}`, `Do 100 ${ex} on breaks.`, count(reps[ex], 100));
    add("fitness", `${ex}-1000`, `1,000 ${ex}`, `Do 1,000 ${ex} on breaks.`, count(reps[ex], 1000));
  }
  const mostWater = [...water.values()].reduce((a, b) => Math.max(a, b), 0);
  add("fitness", "water-8", "Well watered", "Drink 8 glasses of water on break prompts in one day.", count(mostWater, 8));

  // Projects have no status of their own: one is done when it has tasks and all of them are.
  const projects = data.projects.map((p) => {
    const mine = data.tasks.filter((t) => t.projectId === p.id);
    return { have: mine.filter((t) => t.status === "done").length, need: Math.max(1, mine.length) };
  });
  const project = closest(projects);
  add("work", "first-project", "First project done", "Finish every task in a project.", project);
  add("work", "tasks-50", "Fifty tasks", "Mark 50 work tasks done.", count(data.tasks.filter((t) => t.status === "done").length, 50));

  return out;
}

/** Unlocked now and not in `seen`: what the unlock popup announces. */
export function newlyUnlocked(all: Achievement[], seen: ReadonlySet<string>): Achievement[] {
  return all.filter((a) => a.unlocked && !seen.has(a.id));
}
