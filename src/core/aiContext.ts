import { currentConfidence, lastStudied } from "./confidence";
import { courseProgress, nextChapter } from "./courses";
import { addDays, daysBetween, localDay } from "./dates";
import { computePace, rankSubtopics } from "./nextSteps";
import { latestDomainScores } from "./sources";
import { isCoursePack, type AppData, type CertPack, type CertTrack, type CoursePack, type Day, type Pack } from "./types";

/** Compact plain-text summary of one track's progress for the AI coach. Notes only when settings.aiIncludeNotes. */
export function buildCoachContext(data: AppData, pack: Pack, track: CertTrack, today: Day): string {
  return isCoursePack(pack) ? courseContext(data, pack, track, today) : certContext(data, pack, track, today);
}

/**
 * A course track: course name, platform, skills, chapters done and next, and the recent log.
 * Never confidence, exam date or pace: a course has none.
 */
function courseContext(data: AppData, pack: CoursePack, track: CertTrack, today: Day): string {
  const { done, total, pct } = courseProgress(pack, track);
  const next = nextChapter(pack, track);
  const ticked = track.chaptersDone ?? {};
  const lines: string[] = [];
  lines.push(`Course: ${pack.name} on ${pack.platform}${pack.path ? ` (part ${pack.path.order} of the ${pack.path.name} path)` : ""}`);
  lines.push(`Skills: ${pack.skills.join(", ")}`);
  lines.push(`Today: ${today}. Chapters done: ${done} of ${total} (${pct}%).`);
  lines.push(`Next chapter: ${next ? `${next.id} ${next.text}` : "none, the course is finished"}`);
  lines.push("");
  lines.push("Chapters (id | done on | title):");
  const multi = pack.domains.length > 1;
  for (const d of pack.domains) {
    if (multi) lines.push(`${d.name}`);
    for (const s of pack.subtopics.filter((x) => x.domainId === d.id)) {
      lines.push(`${multi ? "  " : ""}${s.id} | ${ticked[s.id] ?? "not yet"} | ${s.text}`);
    }
  }
  lines.push("");
  lines.push(...recentLog(data, track, today));
  return lines.join("\n");
}

function certContext(data: AppData, pack: CertPack, track: CertTrack, today: Day): string {
  const pace = computePace(data, pack, track, today);
  const scores = latestDomainScores(data, track.id);
  const lines: string[] = [];
  lines.push(`Exam: ${pack.name} ${pack.examCode} (blueprint v${pack.blueprintVersion})`);
  lines.push(`Today: ${today}. Days to exam: ${pace.daysLeft ?? "no date set"}. Target confidence: ${track.targetConfidence}/5.`);
  lines.push(`Readiness: ${Math.round(pace.readiness * 100)}%. Pace: ${pace.status}.`);
  lines.push("");
  lines.push("Blueprint (id | confidence 0-5 | last studied):");
  for (const d of pack.domains) {
    const sc = scores[d.id] !== undefined ? `, latest practice score ${scores[d.id]}%` : "";
    lines.push(`${d.id}.0 ${d.name} (${d.weight}%${sc})`);
    for (const s of pack.subtopics.filter((x) => x.domainId === d.id)) {
      const last = lastStudied(data, track.id, s.id);
      lines.push(`  ${s.id} | ${currentConfidence(data, track.id, s.id)} | ${last ? `${daysBetween(last, today)}d ago` : "never"} | ${s.text}`);
    }
  }
  lines.push("");
  lines.push("Top priorities by the app's ranking:");
  for (const r of rankSubtopics(data, pack, track, today).slice(0, 5)) lines.push(`  ${r.subtopicId}: ${r.reason}`);
  lines.push("");
  lines.push(...recentLog(data, track, today));
  return lines.join("\n");
}

/** The track's sessions of the last 14 days (backfill left out). Notes only when settings.aiIncludeNotes. */
function recentLog(data: AppData, track: CertTrack, today: Day): string[] {
  const lines = ["Study log, last 14 days:"];
  const since = addDays(today, -14);
  const recent = data.entries
    .filter((e) => e.trackId === track.id && !e.backfill && localDay(e.at) >= since)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  if (!recent.length) lines.push("  (nothing logged)");
  for (const e of recent) {
    let l = `  ${localDay(e.at)} ${e.type} ${e.minutes}min [${e.subtopicIds.join(",")}]`;
    if (e.score !== undefined) l += ` score ${e.score}`;
    if (e.domainScores) l += ` domains ${JSON.stringify(e.domainScores)}`;
    if (data.settings.aiIncludeNotes && e.note) l += ` note: ${e.note}`;
    lines.push(l);
  }
  return lines;
}

export interface QuizQuestion {
  q: string;
  choices: string[];
  answer: number;
  why: string;
}

/** Every complete JSON object in the text, outermost only, skipping prose, code fences and other braces. */
export function jsonObjects(text: string): object[] {
  const found: object[] = [];
  for (let start = text.indexOf("{"); start >= 0; start = text.indexOf("{", start + 1)) {
    let depth = 0;
    let inString = false;
    for (let i = start; i < text.length; i++) {
      const c = text[i];
      if (inString) {
        if (c === "\\") i++;
        else if (c === '"') inString = false;
      } else if (c === '"') inString = true;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) {
        try {
          found.push(JSON.parse(text.slice(start, i + 1)) as object);
          start = i;
        } catch {
          // Braces in prose; try the next "{".
        }
        break;
      }
    }
  }
  return found;
}

/** Parse the model's quiz reply. Accepts raw JSON or JSON inside a code fence / surrounding text. */
export function parseQuiz(text: string): { questions: QuizQuestion[] } | { error: string } {
  const objects = jsonObjects(text);
  if (!objects.length) return { error: "The coach's reply wasn't valid quiz data." };
  const obj = objects.find((o) => "questions" in o) ?? objects[0];
  const qs = (obj as { questions?: unknown }).questions;
  if (!Array.isArray(qs) || qs.length === 0) return { error: "The quiz came back empty." };
  for (const q of qs) {
    const ok =
      q && typeof q.q === "string" && Array.isArray(q.choices) && q.choices.length >= 2 &&
      q.choices.every((c: unknown) => typeof c === "string") &&
      Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.choices.length && typeof q.why === "string";
    if (!ok) return { error: "A quiz question was malformed." };
  }
  return { questions: qs as QuizQuestion[] };
}

export const COACH_SYSTEM =
  "You are a concise, encouraging study coach for an IT certification candidate. " +
  "You get a summary of their blueprint confidence, recent study log and practice-exam scores. " +
  "Base advice on the data; name specific blueprint ids. No filler.";

export const COURSE_COACH_SYSTEM =
  "You are a concise, encouraging coding coach for someone working through an online course. " +
  "You get the course's chapter list with what is done, and their recent study log. " +
  "Base advice on the data; name specific chapters. No filler.";

/** The coach's system prompt for a pack: certs get the exam coach, courses the course coach. */
export const coachSystemFor = (pack: Pack) => (isCoursePack(pack) ? COURSE_COACH_SYSTEM : COACH_SYSTEM);

export const briefPrompt = (ctx: string, pack?: Pack) =>
  pack && isCoursePack(pack)
    ? `${ctx}\n\nGive today's plan as 3-5 short bullet points: which chapter to work on next, how to practise it, and what to revisit from earlier chapters. Plain text bullets starting with "- ".`
    : `${ctx}\n\nGive today's plan as 3-5 short bullet points: what to study, how (read/lab/practice), and why, given the weights, weak spots and days left. Plain text bullets starting with "- ".`;

export const quizPrompt = (ctx: string, pack: Pack, subtopicId: string) => {
  const sub = pack.subtopics.find((s) => s.id === subtopicId);
  const text = sub?.text ?? subtopicId;
  if (isCoursePack(pack)) {
    return (
      `${ctx}\n\nWrite 5 multiple-choice questions for the ${pack.name} course on ${pack.platform}, chapter ${subtopicId}: "${text}".\n` +
      `Match the learner's progress (chapters done are in the summary). ` +
      `Reply with ONLY JSON: {"questions":[{"q":"...","choices":["...","...","...","..."],"answer":<0-based index>,"why":"one-sentence explanation"}]}`
    );
  }
  const details = sub?.details?.length ? `\nThe vendor's sub-points for it (stay within them):\n${sub.details.map((d) => `- ${d}`).join("\n")}` : "";
  return (
    `${ctx}\n\nWrite 5 exam-style multiple-choice questions for ${pack.name} ${pack.examCode} on blueprint ${subtopicId}: "${text}".${details}\n` +
    `Match the candidate's level (their confidence is in the summary). ` +
    `Reply with ONLY JSON: {"questions":[{"q":"...","choices":["...","...","...","..."],"answer":<0-based index>,"why":"one-sentence explanation"}]}`
  );
};

export const debriefPrompt = (ctx: string) =>
  `${ctx}\n\nThe candidate just logged a practice exam (latest entry above). In 3-5 bullets: what the domain scores say, which blueprint ids to hit next and how. Plain text bullets starting with "- ".`;
