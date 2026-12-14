#!/usr/bin/env node
/**
 * Adds each freeCodeCamp module's lessons to the bundled fcc course packs (src/core/packs/fcc-*.json), read from
 * freeCodeCamp's own repository at the commit the add-cert-pack skill pins:
 *   curriculum/structure/superblocks/<superblock>.json  chapters[].modules[].blocks[]  (a module's lessons, in order)
 *   client/i18n/locales/english/intro.json             <superblock>.blocks.<block>.title / .modules.<module>
 *   curriculum/structure/blocks/<block>.json            blockLabel (kind), challengeOrder[] (the lesson's steps)
 * A chapter is a module (skipping `comingSoon` ones, as the packs do); its id and text are kept, so existing ticks
 * survive. Fails when a module's name no longer matches its chapter.
 *
 * Usage: node tools/fcc-lessons.mjs
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const COMMIT = "0916ba0e7aefd329cffdbd90a541bd1c2529123e";
const RAW = `https://raw.githubusercontent.com/freeCodeCamp/freeCodeCamp/${COMMIT}`;
const PACKS = new URL("../src/core/packs/", import.meta.url);

async function get(path) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${RAW}/${path}`);
    if (res.ok) return res.json();
    if (attempt >= 3) throw new Error(`${path}: HTTP ${res.status}`);
    await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
}

/** Runs `f` over `xs` with at most `n` at once, keeping order. */
async function pool(xs, n, f) {
  const out = new Array(xs.length);
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (next < xs.length) {
      const i = next++;
      out[i] = await f(xs[i]);
    }
  }));
  return out;
}

const intro = await get("client/i18n/locales/english/intro.json");
const files = readdirSync(PACKS).filter((f) => /^fcc-.*\.json$/.test(f));
for (const file of files) {
  const path = join(PACKS.pathname.replace(/^\/(\w:)/, "$1"), file);
  const pack = JSON.parse(readFileSync(path, "utf8"));
  const superblock = new URL(pack.officialUrl).pathname.split("/").filter(Boolean).pop();
  const structure = await get(`curriculum/structure/superblocks/${superblock}.json`);
  const names = intro[superblock];
  const modules = structure.chapters.filter((c) => !c.comingSoon).flatMap((c) => c.modules.filter((m) => !m.comingSoon));
  if (modules.length !== pack.subtopics.length) throw new Error(`${pack.id}: ${modules.length} modules, ${pack.subtopics.length} chapters`);
  let lessons = 0;
  for (const [i, m] of modules.entries()) {
    const chapter = pack.subtopics[i];
    const name = names.modules?.[m.dashedName] ?? names.blocks?.[m.dashedName]?.title;
    if (name !== chapter.text) throw new Error(`${pack.id} ${chapter.id}: module "${name}", chapter "${chapter.text}"`);
    chapter.lessons = await pool(m.blocks, 8, async (block) => {
      const b = await get(`curriculum/structure/blocks/${block}.json`);
      const title = names.blocks?.[block]?.title;
      if (!title) throw new Error(`${pack.id}: no title for ${block}`);
      if (!b.blockLabel || !b.challengeOrder?.length) throw new Error(`${pack.id}: ${block} has no label or steps`);
      return { id: block, title, kind: b.blockLabel, steps: b.challengeOrder.length };
    });
    lessons += chapter.lessons.length;
  }
  writeFileSync(path, JSON.stringify(pack, null, 2) + "\n");
  console.log(`${pack.id}: ${pack.subtopics.length} chapters, ${lessons} lessons`);
}
