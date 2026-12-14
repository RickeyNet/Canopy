import { currentConfidence, lastStudied } from "./confidence";
import { courseProgress, nextChapter } from "./courses";
import { addDays, daysBetween, localDay } from "./dates";
import { computePace, rankSubtopics } from "./nextSteps";
import { readiness, readinessLine } from "./readiness";
import { latestDomainScores } from "./sources";
import {
  isCoursePack, type AppData, type CertPack, type CertTrack, type CoursePack, type Day, type Pack, type QuizTemplateKind, type Settings,
  type TestQuestion,
} from "./types";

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
  const paths = (pack.paths ?? []).map((p) => `part ${p.order} of the ${p.name} path`);
  lines.push(`Course: ${pack.name} on ${pack.platform}${paths.length ? ` (${paths.join("; ")})` : ""}`);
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
  lines.push(`Confidence toward target: ${Math.round(pace.readiness * 100)}%. Pace: ${pace.status}.`);
  lines.push(readinessLine(readiness(data, pack, track, today), track.readinessCheck));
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

export const debriefPrompt = (ctx: string) =>
  `${ctx}\n\nThe candidate just logged a practice exam (latest entry above). In 3-5 bullets: what the domain scores say, which blueprint ids to hit next and how. Plain text bullets starting with "- ".`;

// ---------- Practice tests (core/testSession.ts runs them) ----------

/** Question counts a practice test offers. */
export const TEST_SIZES = [5, 10, 20] as const;
export const DEFAULT_TEST_SIZE = 10;
/** Recent stems sent to the AI to leave out. */
const AVOID_STEMS = 40;

/**
 * The built-in practice-test prompt templates, editable in Settings > AI coach. Placeholders: {count} questions,
 * {subject} the exam or course, {topics} the topics with how many questions each (and the vendor's sub-points),
 * {avoid} recently asked stems. A template without {topics} or {avoid} gets them added at the end. The reply format
 * (`TEST_REPLY_FORMAT`) is always added by the app, so an edit can't break reading the reply.
 */
export const QUIZ_TEMPLATES: Record<QuizTemplateKind, string> = {
  cert:
    "Write {count} exam-style multiple-choice questions for {subject}, asking on each topic below as many questions " +
    "as the number after it says. Make most of them scenario questions, as on the real exam: a short situation from a " +
    "real network or job, then what to do, what is wrong or what happens next. Match the candidate's level: their " +
    "confidence (0-5) is next to each topic; at 0-2 test the core idea, at 3-5 test edge cases and close choices. " +
    "Stay within the vendor's sub-points listed under a topic and name the one each question tests. Wrong choices " +
    "must be plausible mistakes a candidate really makes.\n\nTopics:\n{topics}\n\n{avoid}",
  course:
    "Write {count} multiple-choice questions for {subject}, asking on each chapter below as many questions as the " +
    "number after it says. Mix concept checks with short code or scenario questions: what this code prints, which " +
    "fix works, which approach fits. Match the learner's progress: only what the chapters listed teach. Wrong " +
    "choices must be plausible mistakes a learner really makes.\n\nChapters:\n{topics}\n\n{avoid}",
};

/** What every practice-test reply must look like. Always added after the template. */
export const TEST_REPLY_FORMAT =
  'Reply with ONLY JSON, no other text: {"questions":[{"subtopicId":"<topic id from the list>","q":"<question>",' +
  '"choices":["...","...","...","..."],"answer":<0-3, index of the right choice>,' +
  '"explanation":"<2-4 sentences: why the right answer is right, teaching the concept>",' +
  '"whyWrong":{"<index of each wrong choice>":"<why that choice is wrong: the misconception it reflects>"},' +
  '"reference":{"blueprintId":"<topic id>","subPoint":"<the sub-point it tests, if any>"}}]}. ' +
  "Every question: exactly 4 distinct choices, one right answer, and a whyWrong for each of the 3 wrong choices.";

/** The template used for a pack: the user's own from Settings, else the built-in one. */
export function quizTemplate(settings: Settings, pack: Pack): string {
  const kind: QuizTemplateKind = isCoursePack(pack) ? "course" : "cert";
  return settings.quizTemplates?.[kind] ?? QUIZ_TEMPLATES[kind];
}

/** One topic of a practice test and how many questions to ask on it. */
export interface PlanItem {
  subtopicId: string;
  n: number;
}

/**
 * A mixed practice test across the weakest topics: the top ceil(count/2) of `rankSubtopics` (a course: only chapters
 * done and the next one), each weighted by its rank (N for the weakest down to 1) times its domain weight. Each topic
 * gets one question, the rest go by weight, largest remainders first. Topics with none are left out.
 */
export function quizPlan(data: AppData, pack: Pack, track: CertTrack, today: Day, count = DEFAULT_TEST_SIZE): PlanItem[] {
  let ranked = rankSubtopics(data, pack, track, today).map((r) => r.subtopicId);
  if (isCoursePack(pack)) {
    const next = nextChapter(pack, track)?.id;
    const ticked = track.chaptersDone ?? {};
    const open = ranked.filter((id) => ticked[id] !== undefined || id === next);
    ranked = open.length ? open : [pack.subtopics[0].id];
  }
  const total = Math.max(1, Math.round(count));
  const topics = ranked.slice(0, Math.min(ranked.length, Math.ceil(total / 2)));
  const weightOf = (id: string) => pack.domains.find((d) => d.id === pack.subtopics.find((s) => s.id === id)?.domainId)?.weight ?? 1;
  const w = topics.map((id, i) => (topics.length - i) * Math.max(weightOf(id), 0.0001));
  const sum = w.reduce((a, b) => a + b, 0);
  const rest = total - topics.length;
  const raw = w.map((x) => (rest * x) / sum);
  const n = raw.map((r) => 1 + Math.floor(r));
  let left = total - n.reduce((a, b) => a + b, 0);
  const byRemainder = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of byRemainder) {
    if (left-- <= 0) break;
    n[i]++;
  }
  return topics.map((subtopicId, i) => ({ subtopicId, n: n[i] })).filter((p) => p.n > 0);
}

/** Fill a template's {name} placeholders; {topics} and {avoid} are added at the end when the template has none. */
export function fillTemplate(template: string, vars: Record<string, string>): string {
  let out = template;
  for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(v);
  for (const k of ["topics", "avoid"]) if (!template.includes(`{${k}}`) && vars[k]) out += `\n\n${vars[k]}`;
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

const subjectOf = (pack: Pack) => (isCoursePack(pack) ? `the ${pack.name} course on ${pack.platform}` : `${pack.name} ${pack.examCode}`);

function topicLines(data: AppData, pack: Pack, track: CertTrack, plan: PlanItem[]): string {
  const next = isCoursePack(pack) ? nextChapter(pack, track)?.id : undefined;
  return plan.map(({ subtopicId, n }) => {
    const s = pack.subtopics.find((x) => x.id === subtopicId);
    const text = s?.text ?? subtopicId;
    const qs = `${n} question${n === 1 ? "" : "s"}`;
    if (isCoursePack(pack)) {
      const state = (track.chaptersDone ?? {})[subtopicId] !== undefined ? "done" : subtopicId === next ? "next chapter" : "not started";
      return `- ${subtopicId} "${text}" (${state}): ${qs}`;
    }
    const d = pack.domains.find((x) => x.id === s?.domainId);
    const head = `- ${subtopicId} "${text}" (${d ? `${d.name}, ${d.weight}% of the exam, ` : ""}confidence ${currentConfidence(data, track.id, subtopicId)}/5): ${qs}`;
    const subs = s?.details?.length ? `\n${s.details.map((x) => `    - ${x}`).join("\n")}` : "";
    return head + subs;
  }).join("\n");
}

/** The recently asked stems of a track to leave out, newest first; "" when there are none. */
function avoidBlock(data: AppData, trackId: string): string {
  const stems = (data.recentStems?.[trackId] ?? []).slice(-AVOID_STEMS).reverse();
  return stems.length ? `Don't ask these again or reword them (asked recently):\n${stems.map((x) => `- ${x}`).join("\n")}` : "";
}

/**
 * The practice-test prompt: the coach summary, the template (Settings > AI coach, or built-in) filled with the plan's
 * topics, the recent stems to leave out, then the reply format. `quizPlan` makes a mixed plan; a single-topic test
 * passes `[{ subtopicId, n: count }]`.
 */
export function practiceTestPrompt(data: AppData, pack: Pack, track: CertTrack, today: Day, plan: PlanItem[]): string {
  const count = plan.reduce((a, p) => a + p.n, 0);
  const body = fillTemplate(quizTemplate(data.settings, pack), {
    count: String(count),
    subject: subjectOf(pack),
    topics: topicLines(data, pack, track, plan),
    avoid: avoidBlock(data, track.id),
  });
  return `${buildCoachContext(data, pack, track, today)}\n\n${body}\n\n${TEST_REPLY_FORMAT}`;
}

const LETTER = ["A", "B", "C", "D"];

/** "Explain more" on one question of a review: the question, its choices, the right answer and the user's own. */
export function explainMorePrompt(pack: Pack, q: TestQuestion, chosen: number | null): string {
  const s = pack.subtopics.find((x) => x.id === q.subtopicId);
  const lines = [
    `A learner studying ${subjectOf(pack)} answered this practice question on ${q.subtopicId} "${s?.text ?? q.subtopicId}".`,
    "",
    `Question: ${q.q}`,
    ...q.choices.map((c, i) => `${LETTER[i]}) ${c}`),
    "",
    `Right answer: ${LETTER[q.answer]}. Their answer: ${chosen === null ? "none (left unanswered)" : LETTER[chosen]}.`,
    `Explanation they were shown: ${q.explanation}`,
    "",
    chosen !== null && chosen !== q.answer
      ? "Explain more: teach the concept behind this question, why the right answer fits the scenario, and exactly why their answer doesn't (the misconception behind it). End with one tip to remember it. 4-8 sentences, plain text."
      : "Explain more: teach the concept behind this question in more depth, why the right answer fits the scenario and how to rule out the others. End with one tip to remember it. 4-8 sentences, plain text.",
  ];
  return lines.join("\n");
}
