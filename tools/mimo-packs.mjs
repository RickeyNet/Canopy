#!/usr/bin/env node
/**
 * Writes the Mimo course packs (src/core/packs/mimo-*.json) from docs/sources/mimo-web-outline.json, the outline of
 * every track as the logged-in Mimo web app lists it (see the add-cert-pack skill for how it is read).
 * One pack per track; chapters are the released sections (id = section index), each with its lessons and then its
 * optional projects. Sections not released yet are left out and counted in the pack's note.
 * Fails on a track it has no pack for, or a mapped track the file lacks. A new pack also goes in packs/courses.ts.
 *
 * Usage: node tools/mimo-packs.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";

const SOURCE = new URL("../docs/sources/mimo-web-outline.json", import.meta.url);
const PACKS = new URL("../src/core/packs/", import.meta.url);

const WEB = ["html", "css", "javascript", "react", "sql"];
/** Track id -> [pack id, skills, public course page under mimo.org/courses ("" when there is none)]. */
const TRACKS = {
  226: ["mimo-learn-python", ["python"], "learn-python"],
  50: ["mimo-full-stack-development", WEB, "full-stack-development"],
  219: ["mimo-front-end-development", ["html", "css", "javascript", "react"], "front-end-development"],
  236: ["mimo-back-end-development", ["javascript", "sql"], "back-end-development"],
  194: ["mimo-learn-html", ["html"], "learn-html"],
  225: ["mimo-learn-css", ["css"], "learn-css"],
  197: ["mimo-learn-javascript", ["javascript"], "learn-javascript"],
  228: ["mimo-learn-typescript", ["typescript"], "learn-typescript"],
  243: ["mimo-learn-react", ["react"], "learn-react"],
  145: ["mimo-learn-sql", ["sql"], "learn-sql"],
  214: ["mimo-learn-swift-programming", ["swift"], "learn-swift-programming"],
  277: ["mimo-machine-learning-with-python", ["python", "ai"], "machine-learning-with-python"],
  273: ["mimo-how-ai-works", ["ai"], "how-ai-works"],
  274: ["mimo-ai-agents", ["ai"], "ai-agents"],
};

const { retrieved, tracks } = JSON.parse(readFileSync(SOURCE, "utf8"));
const missing = Object.keys(TRACKS).filter((id) => !tracks.some((t) => String(t.id) === id));
if (missing.length) throw new Error(`tracks missing from the outline: ${missing.join(", ")}`);

/** A section's lessons in the app's order, then its optional projects; ids are '<section>.<n>'. */
function lessonsOf(section) {
  const all = [
    ...section.lessons.map((l) => ({ title: l.part ? `${l.title} (part ${l.part})` : l.title, kind: l.kind })),
    ...(section.optionalProjects ?? []).map((p) => ({ title: p.title, kind: "optional-project" })),
  ];
  return all.map(({ title, kind }, i) => ({ id: `${section.index}.${i + 1}`, title, kind, steps: 1 }));
}

// Everything is checked before the first file is written.
const packs = tracks.map((track) => {
  if (!TRACKS[track.id]) throw new Error(`no pack for track ${track.id} (${track.name}): add it to TRACKS`);
  const [id, skills, page] = TRACKS[track.id];
  const released = track.sections.filter((s) => !s.comingSoon);
  const soon = track.sections.length - released.length;
  for (const s of released) {
    if (!s.index || !s.title || !s.lessons?.length) throw new Error(`${track.name}: a section lacks an index, title or lessons`);
  }
  const officialUrl = page ? `https://mimo.org/courses/${page}` : track.url;
  return {
    kind: "course",
    id,
    name: `Mimo: ${track.name}`,
    platform: "Mimo",
    skills,
    officialUrl,
    retrieved,
    ...(soon ? { note: `${soon} more ${soon === 1 ? "section is" : "sections are"} still to come.` } : {}),
    domains: [{ id: "1", name: track.name, weight: 100 }],
    subtopics: released.map((s) => ({
      id: String(s.index),
      domainId: "1",
      text: s.title,
      ...(s.description ? { details: [s.description] } : {}),
      lessons: lessonsOf(s),
    })),
    suggestedSources: [{ name: `Mimo ${track.name}`, kind: "course", url: track.url }],
  };
});

for (const pack of packs) {
  writeFileSync(new URL(`${pack.id}.json`, PACKS), JSON.stringify(pack, null, 2) + "\n");
  const lessons = pack.subtopics.reduce((n, s) => n + s.lessons.length, 0);
  console.log(`${pack.id}: ${pack.subtopics.length} chapters, ${lessons} lessons`);
}
